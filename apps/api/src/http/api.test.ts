import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { z } from "zod";
import { Answer, Result, Rubric } from "@touchstone/shared";
import { MemoryFiles } from "../data/files";
import { Store } from "../data/store";
import { MemoryTable } from "../data/table";
import { loadFixture } from "../fixtures";
import { makeHandlers } from "./handlers";
import { route, type Caller } from "./router";

const teacher: Caller = { id: "t1", role: "teacher", email: "instructor@example.com", name: "Demo Instructor" };
const student: Caller = { id: "s1", role: "student", email: "student@example.com" };
const stranger: Caller = { id: "s2", role: "student", email: "other@example.com" };
const rubric = loadFixture("demo", "rubric.json", Rubric);
const result = loadFixture("demo", "result.json", Result);
const answers = loadFixture("demo", "answers.json", z.array(Answer));

function setup(options: { pipelineDown?: boolean } = {}) {
  const store = new Store(new MemoryTable());
  const files = new MemoryFiles();
  const started: Array<{ copyId: string; rubricVersion: number }> = [];
  const handlers = makeHandlers({
    store,
    files,
    now: () => new Date("2026-12-18T10:00:00Z"),
    startPipeline: async (i) => {
      if (options.pipelineDown) throw new Error("Step Functions unavailable");
      started.push(i);
    },
    startDraft: async () => {},
  });
  const call = async (caller: Caller | null, method: string, path: string, body?: unknown) =>
    route(handlers, { method, path, caller, body: body === undefined ? null : JSON.stringify(body) });
  /** Asks for an upload link and "uploads" a small PDF to it, as the browser would. */
  const upload = async (caller: Caller, examId: string) => {
    const link = (
      await call(caller, "POST", `/exams/${examId}/uploads`, {
        purpose: "copy",
        fileName: "a.pdf",
        contentType: "application/pdf",
        sizeBytes: 1000,
      })
    ).body as { key: string };
    await files.put(link.key, new Uint8Array(1000), "application/pdf");
    return link;
  };
  return { store, files, started, call, upload };
}

async function courseAndExam(call: ReturnType<typeof setup>["call"]) {
  const course = (
    await call(teacher, "POST", "/courses", { code: "EEE101", title: "Electrical Sciences", term: "semester_1", academicYear: "2026-27" })
  ).body as { id: string; joinCode: string };
  const exam = (await call(teacher, "POST", "/exams", { courseId: course.id, title: "Quiz 1", kind: "quiz", maxMarks: 6 })).body as {
    id: string;
  };
  return { course, exam };
}

describe("HTTP API", () => {
  test("no role, wrong role and bad bodies are refused with contract errors", async () => {
    const { call } = setup();
    assert.equal((await call(null, "GET", "/me")).status, 401);
    assert.equal((await call(student, "POST", "/courses", {})).status, 403);
    const bad = await call(teacher, "POST", "/courses", { code: "" });
    assert.equal(bad.status, 400);
    assert.equal((bad.body as { error: { code: string } }).error.code, "validation_failed");
    assert.equal((await call(teacher, "GET", "/nowhere")).status, 404);
  });

  test("GET /me saves the user from the login token", async () => {
    const { call, store } = setup();
    const me = await call(teacher, "GET", "/me");
    assert.deepEqual(me.body, { id: "t1", role: "teacher", email: "instructor@example.com", displayName: "Demo Instructor" });
    assert.equal((await store.getUser("t1"))?.displayName, "Demo Instructor");
  });

  test("instructor → course → exam → rubric; student joins and uploads; pipeline starts", async () => {
    const { call, started, upload: uploadAs } = setup();
    const { course, exam } = await courseAndExam(call);
    assert.match(course.joinCode, /^[A-HJ-NP-Z2-9]{6}$/);

    // Fixed path "/courses/join" isn't mistaken for a course id.
    assert.equal((await call(student, "POST", "/courses/join", { joinCode: "ZZZZZZ" })).status, 404);
    assert.equal((await call(student, "POST", "/courses/join", { joinCode: course.joinCode })).status, 200);
    const list = (await call(teacher, "GET", "/courses")).body as { items: Array<{ exams: number; students: number }> };
    assert.deepEqual([list.items[0]!.exams, list.items[0]!.students], [1, 1]);

    // A student outside the course can't see the exam.
    assert.equal((await call(stranger, "GET", `/exams/${exam.id}`)).status, 403);

    // Marking needs a locked rubric that adds up to the exam's marks.
    const upload = await uploadAs(student, exam.id);
    assert.equal(
      ((await call(student, "POST", `/exams/${exam.id}/copies`, { pdfKey: upload.key })).body as { error: { code: string } }).error.code,
      "rubric_not_locked",
    );
    await call(teacher, "PUT", `/exams/${exam.id}/rubric`, { choiceRule: "first_attempted", questions: rubric.questions });
    const mismatch = await call(teacher, "PATCH", `/exams/${exam.id}`, { maxMarks: 10 }).then(() =>
      call(teacher, "POST", `/exams/${exam.id}/rubric/lock`),
    );
    assert.equal((mismatch.body as { error: { code: string } }).error.code, "rubric_total_mismatch");
    await call(teacher, "PATCH", `/exams/${exam.id}`, { maxMarks: 6 });
    assert.equal(((await call(teacher, "POST", `/exams/${exam.id}/rubric/lock`)).body as Rubric).status, "locked");
    assert.equal((await call(teacher, "PUT", `/exams/${exam.id}/rubric`, { choiceRule: "best", questions: rubric.questions })).status, 409);

    const copy = await call(student, "POST", `/exams/${exam.id}/copies`, { pdfKey: upload.key });
    assert.equal(copy.status, 200);
    assert.deepEqual(started, [{ copyId: (copy.body as { id: string }).id, rubricVersion: 1 }]);
    assert.equal((copy.body as { label: string }).label, "Copy 01");
    const again = await call(student, "POST", "/exams/" + exam.id + "/copies", { pdfKey: upload.key });
    assert.deepEqual(again.body, copy.body);
    assert.equal(started.length, 1);

    // Revising makes version 2 as a draft; version 1 stays locked.
    assert.equal(((await call(teacher, "POST", `/exams/${exam.id}/rubric/revise`)).body as Rubric).version, 2);
  });

  test("students see results only after release; a review recomputes the total", async () => {
    const { call, store, upload: uploadAs } = setup();
    const { course, exam } = await courseAndExam(call);
    await call(student, "POST", "/courses/join", { joinCode: course.joinCode });
    await store.putRubric({ ...rubric, examId: exam.id });
    const upload = await uploadAs(student, exam.id);
    const copyId = ((await call(student, "POST", `/exams/${exam.id}/copies`, { pdfKey: upload.key })).body as { id: string }).id;

    // Pretend the pipeline ran: the demo's answers and result, on this copy.
    await store.putAnswers(
      copyId,
      answers.map((a) => ({ ...a, copyId })),
    );
    await store.putResult({ ...result, copyId, examId: exam.id });
    await store.updateCopy(copyId, (c) => ({ ...c, status: "needs_review" }));

    const hidden = (await call(student, "GET", `/copies/${copyId}`)).body as { result?: unknown };
    assert.equal(hidden.result, undefined);
    assert.ok(!("analysis" in hidden));
    assert.equal((await call(teacher, "POST", "/exams/" + exam.id + "/release")).status, 400);
    assert.equal(((await call(student, "GET", "/me/copies")).body as { items: Array<{ total?: number }> }).items[0]!.total, undefined);

    const reviewed = await call(teacher, "PUT", `/copies/${copyId}/steps/q3a-s1/review`, { action: "override", marks: 1 });
    assert.equal(reviewed.status, 200);
    assert.deepEqual([(reviewed.body as Result).total, (reviewed.body as Result).flaggedCount], [5.5, 0]);
    assert.equal((await store.getCopy(copyId))?.status, "marked");
    assert.equal((await call(teacher, "PUT", `/copies/${copyId}/steps/q3a-s1/review`, { action: "override", marks: 5 })).status, 400);

    await call(teacher, "POST", `/exams/${exam.id}/release`);
    const shown = (await call(student, "GET", `/copies/${copyId}`)).body as { result?: Result };
    assert.equal(shown.result?.total, 5.5);
    const { analysis } = shown as import("@touchstone/shared").CopyDetail;
    assert.equal(analysis?.questions[0]?.topic, rubric.questions[0]?.topic);
    assert.ok(analysis?.questions[0]?.steps[0]?.description);
    assert.ok(!JSON.stringify(analysis).includes("acceptable"));
    assert.equal((await call(teacher, "POST", "/exams/" + exam.id + "/rubric/revise")).status, 400);
    assert.equal((await call(stranger, "GET", `/copies/${copyId}`)).status, 403);
  });
});

describe("nothing gets stuck", () => {
  test("a copy whose upload never arrived is refused", async () => {
    const { call, store } = setup();
    const { course, exam } = await courseAndExam(call);
    await call(student, "POST", "/courses/join", { joinCode: course.joinCode });
    await store.putRubric({ ...rubric, examId: exam.id });
    const link = (
      await call(student, "POST", `/exams/${exam.id}/uploads`, {
        purpose: "copy",
        fileName: "a.pdf",
        contentType: "application/pdf",
        sizeBytes: 1000,
      })
    ).body as { key: string };
    const res = await call(student, "POST", `/exams/${exam.id}/copies`, { pdfKey: link.key });
    assert.equal((res.body as { error: { code: string } }).error.code, "validation_failed");
  });

  test("if marking can't start, the copy is saved as failed, not left waiting", async () => {
    const { call, store, upload } = setup({ pipelineDown: true });
    const { course, exam } = await courseAndExam(call);
    await call(student, "POST", "/courses/join", { joinCode: course.joinCode });
    await store.putRubric({ ...rubric, examId: exam.id });
    const res = await call(student, "POST", `/exams/${exam.id}/copies`, { pdfKey: (await upload(student, exam.id)).key });
    assert.equal((res.body as { error: { code: string } }).error.code, "pipeline_failed");
    const [copy] = await store.listCopiesByExam(exam.id);
    assert.equal(copy?.status, "failed");
  });
});

describe("caller from the login token", () => {
  test("role comes from the Cognito group, however the authorizer writes it", async () => {
    const { callerOf, groupsOf } = await import("./caller");
    assert.deepEqual(groupsOf("[teacher]"), ["teacher"]);
    assert.deepEqual(groupsOf("[admins student]"), ["admins", "student"]);
    assert.deepEqual(groupsOf(["teacher"]), ["teacher"]);
    assert.deepEqual(callerOf({ sub: "u1", email: "a@example.com", "cognito:groups": "[student]" }), {
      id: "u1",
      role: "student",
      email: "a@example.com",
    });
    assert.equal(callerOf({ sub: "u1", email: "a@example.com" }), null);
  });
});

test("three instructors see only their own class of forty students", async () => {
  const { call, store, upload } = setup();
  for (let i = 0; i < 3; i++) {
    const owner = { ...teacher, id: "prof" + i };
    const c = (await call(owner, "POST", "/courses", { code: "SCI10" + i, title: "Circuits", term: "semester_1", academicYear: "2026-27" }))
      .body as { id: string; joinCode: string };
    const exam = (await call(owner, "POST", "/exams", { courseId: c.id, title: "Quiz", kind: "quiz", maxMarks: 6 })).body as { id: string };
    const base = "/exams/" + exam.id;
    await store.putRubric({ ...rubric, examId: exam.id });
    const students = Array.from({ length: 40 }, (_, j) => ({ ...student, id: "student" + i + "-" + j }));
    await Promise.all(
      students.map(async (s, j) => {
        assert.equal((await call(s, "POST", "/courses/join", { joinCode: c.joinCode })).status, 200);
        const pdfKey = (await upload(s, exam.id)).key;
        const copy = (await call(s, "POST", base + "/copies", { pdfKey })).body as { id: string };
        await store.putResult({ ...result, examId: exam.id, copyId: copy.id, flaggedCount: j === 0 ? 1 : 0 });
        await store.updateCopy(copy.id, (c) => ({ ...c, status: j === 0 ? "needs_review" : "marked" }));
      }),
    );
    assert.equal(new Set((await store.listCopiesByExam(exam.id)).map((c) => c.label)).size, 40);
    const list = (await call(owner, "GET", "/courses")).body as { items: { students: number }[] };
    assert.deepEqual(
      list.items.map((c) => c.students),
      [40],
    );
    const report = (await call(owner, "GET", base + "/heatmap")).body as { copies: number; mean: number };
    assert.equal(report.copies, 39);
    assert.equal(report.mean, result.total);
    assert.equal((await call({ ...owner, id: "prof" + ((i + 1) % 3) }, "GET", base + "/heatmap")).status, 403);
    assert.equal((await call(students[1]!, "GET", base + "/copies")).status, 403);
    assert.equal((await call(owner, "POST", base + "/release")).status, 400);
  }
});
