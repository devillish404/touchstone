import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Result, Rubric } from "@touchstone/shared";
import type { CoursePresentation, Material, PresentationJob } from "@touchstone/shared";
import { BedrockGateway } from "../model/bedrock";
import { generatePresentation } from "../pipeline/presentation";
import { MemoryFiles } from "../data/files";
import { Store } from "../data/store";
import { MemoryTable } from "../data/table";
import { answers, markSample, rubric } from "../testing/sample";
import { MemoryRoleGroups } from "./cognito-roles";
import { makeHandlers } from "./handlers";
import { route, type Caller, type Identity } from "./router";

const teacher: Caller = { id: "t1", role: "teacher", email: "instructor@example.com", name: "Test Instructor" };
const student: Caller = { id: "s1", role: "student", email: "student@example.com" };
const stranger: Caller = { id: "s2", role: "student", email: "other@example.com" };
const result = markSample();

function setup(options: { pipelineDown?: boolean } = {}) {
  const store = new Store(new MemoryTable());
  const files = new MemoryFiles();
  const roles = new MemoryRoleGroups();
  const jobs: PresentationJob[] = [];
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
    startPresentation: async job => { jobs.push(job); },
    roles,
  });
  const call = async (caller: Identity | null, method: string, path: string, body?: unknown) =>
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
  return { store, files, started, call, upload, roles, jobs };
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
    assert.deepEqual(me.body, { id: "t1", role: "teacher", email: "instructor@example.com", displayName: "Test Instructor" });
    assert.equal((await store.getUser("t1"))?.displayName, "Test Instructor");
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

    // Until the rubric is locked, a student in the course doesn't see the exam anywhere; the instructor does.
    const examsSeen = async (who: Caller) => {
      const items = async (path: string) => ((await call(who, "GET", path)).body as { items: unknown[] }).items;
      const [summary] = (await items("/courses")) as Array<{ exams: number }>;
      return [(await items(`/courses/${course.id}/exams`)).length, (await items("/exams")).length, summary!.exams, (await call(who, "GET", `/exams/${exam.id}`)).status];
    };
    assert.deepEqual(await examsSeen(student), [0, 0, 0, 404]);
    assert.deepEqual(await examsSeen(teacher), [1, 1, 1, 200]);
    const tooEarly = { purpose: "copy", fileName: "a.pdf", contentType: "application/pdf", sizeBytes: 1000 };
    assert.equal((await call(student, "POST", `/exams/${exam.id}/uploads`, tooEarly)).status, 404);

    // Locking needs a rubric that adds up to the exam's marks.
    await call(teacher, "PUT", `/exams/${exam.id}/rubric`, { choiceRule: "first_attempted", questions: rubric.questions });
    const mismatch = await call(teacher, "PATCH", `/exams/${exam.id}`, { maxMarks: 10 }).then(() =>
      call(teacher, "POST", `/exams/${exam.id}/rubric/lock`),
    );
    assert.equal((mismatch.body as { error: { code: string } }).error.code, "rubric_total_mismatch");
    await call(teacher, "PATCH", `/exams/${exam.id}`, { maxMarks: 6 });
    assert.equal(((await call(teacher, "POST", `/exams/${exam.id}/rubric/lock`)).body as Rubric).status, "locked");
    assert.equal((await call(teacher, "PUT", `/exams/${exam.id}/rubric`, { choiceRule: "best", questions: rubric.questions })).status, 409);

    assert.deepEqual(await examsSeen(student), [1, 1, 1, 200]);

    const upload = await uploadAs(student, exam.id);
    const copy = await call(student, "POST", `/exams/${exam.id}/copies`, { pdfKey: upload.key });
    assert.equal(copy.status, 200);
    assert.deepEqual(started, [{ copyId: (copy.body as { id: string }).id, rubricVersion: 1 }]);
    assert.equal((copy.body as { label: string }).label, "Copy 01");
    const again = await call(student, "POST", "/exams/" + exam.id + "/copies", { pdfKey: upload.key });
    assert.deepEqual(again.body, copy.body);
    assert.equal(started.length, 1);

    // Revising makes version 2 as a draft; version 1 stays locked, so the exam stays visible.
    assert.equal(((await call(teacher, "POST", `/exams/${exam.id}/rubric/revise`)).body as Rubric).version, 2);
    assert.deepEqual(await examsSeen(student), [1, 1, 1, 200]);
  });

  test("students see results only after release; a review recomputes the total", async () => {
    const { call, store, upload: uploadAs } = setup();
    const { course, exam } = await courseAndExam(call);
    await call(student, "POST", "/courses/join", { joinCode: course.joinCode });
    await store.putRubric({ ...rubric, examId: exam.id });
    const upload = await uploadAs(student, exam.id);
    const copyId = ((await call(student, "POST", `/exams/${exam.id}/copies`, { pdfKey: upload.key })).body as { id: string }).id;

    // Pretend the pipeline ran: the sample answers and result, on this copy.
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
    assert.deepEqual(callerOf({ sub: "u1", email: "a@example.com", "cognito:groups": "[student]" }), { id: "u1", role: "student", email: "a@example.com" });
    assert.deepEqual(callerOf({ sub: "u1", email: "a@example.com" }), { id: "u1", email: "a@example.com" }, "signed in, no role yet");
    assert.equal(callerOf({ email: "a@example.com", "cognito:groups": "[student]" }), null, "no sub: not signed in");
  });
});

describe("choosing a role (POST /me/role)", () => {
  const newcomer = { id: "n1", email: "new@example.com" };

  test("a login with no role can only choose one", async () => {
    const { call } = setup();
    const res = await call(newcomer, "GET", "/courses");
    assert.equal(res.status, 403);
    assert.equal((res.body as { error: { code: string } }).error.code, "role_not_chosen");
    assert.equal((await call(null, "GET", "/courses")).status, 401, "no login at all is still 401");
  });

  test("the first choice sticks: the account joins the group and is saved", async () => {
    const { call, roles, store } = setup();
    const res = await call(newcomer, "POST", "/me/role", { role: "teacher" });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { id: "n1", role: "teacher", email: "new@example.com", displayName: "new" });
    assert.deepEqual(await roles.get("n1"), ["teacher"]);
    assert.equal((await store.getUser("n1"))?.role, "teacher");
  });

  test("an account can't take a second role, or pick again, even with an old token", async () => {
    const { call, roles } = setup();
    await call(newcomer, "POST", "/me/role", { role: "student" });
    for (const role of ["teacher", "student"]) {
      const again = await call(newcomer, "POST", "/me/role", { role }); // token from before the first choice: no group in it
      assert.equal(again.status, 409);
      assert.equal((again.body as { error: { code: string } }).error.code, "role_already_set");
    }
    const withRole = await call({ ...newcomer, role: "student" }, "POST", "/me/role", { role: "teacher" });
    assert.equal(withRole.status, 409);
    assert.deepEqual(await roles.get("n1"), ["student"]);
  });

  test("a role that isn't instructor or student is refused", async () => {
    const { call } = setup();
    const res = await call(newcomer, "POST", "/me/role", { role: "admin" });
    assert.equal(res.status, 400);
  });

  test("if two choices race, neither sticks and the account can choose again", async () => {
    const { call, roles } = setup();
    const add = roles.add.bind(roles);
    roles.add = async (id, role) => {
      await add(id, role);
      await add(id, role === "teacher" ? "student" : "teacher"); // the other request lands at the same moment
    };
    const res = await call(newcomer, "POST", "/me/role", { role: "teacher" });
    assert.equal(res.status, 409);
    assert.deepEqual(await roles.get("n1"), ["student"], "ours is undone; the other request's own check undoes the rest");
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

describe("Course presentations", () => {
  const material = { kind: "notes", title: "Field notes", text: "At 2 A, a 3 ohm resistor drops 6 V." };
  const brief = { prompt: "Explain @M1", count: 2, theme: "paper" };
  const slide = { layout: "title", title: "Voltage", points: ["Voltage is current times resistance."], notes: "", source: "M1" };
  const lecture = { title: "Circuits", slides: [slide, { ...slide, layout: "question", title: "What is the voltage?", points: ["6 V"] }] };

  test("isolates materials and decks, runs one model job and rejects stale edits", async () => {
    const { call, store, files, jobs } = setup();
    const { course } = await courseAndExam(call);
    const other = { ...teacher, id: "different" };
    const root = "/courses/" + course.id;
    const url = root + "/presentations";
    for (const who of [student, other]) {
      assert.equal((await call(who, "GET", url)).status, 403);
      assert.equal((await call(who, "POST", root + "/materials", material)).status, 403);
    }
    const chosen = (await call(teacher, "POST", root + "/materials", material)).body as Material;
    await call(teacher, "POST", root + "/materials", { ...material, text: "UNSELECTED" });
    const desk = await call(teacher, "GET", url);
    assert.equal(desk.status, 200);
    assert(!JSON.stringify(desk.body).includes("UNSELECTED"));
    const input = { ...brief, materials: [{ id: chosen.id, tag: "M1" }] };
    assert.equal((await call(teacher, "POST", url, { ...input, prompt: "Use @M3" })).status, 400);
    const second = await courseAndExam(call);
    assert.equal((await call(teacher, "POST", "/courses/" + second.course.id + "/presentations", input)).status, 400);
    assert.equal(jobs.length, 0);
    const created = await call(teacher, "POST", url, input);
    assert.equal(created.status, 200);
    const path = url + "/" + (created.body as CoursePresentation).id;
    assert.equal((await call(other, "GET", path)).status, 403);
    const sent: string[] = [];
    const gateway = new BedrockGateway({ send: async (cmd: { input: unknown }) => {
      sent.push(JSON.stringify(cmd.input));
      return { stopReason: "end_turn", output: { message: { role: "assistant", content: [{ text: JSON.stringify(lecture) }] } } };
    } } as never, () => "au.anthropic.claude-sonnet-4-6");
    const run = () => generatePresentation(jobs[0]!, { store, files, gateway, render: async function* () { throw new Error(); } });
    await Promise.all([run(), run()]);
    assert.equal(sent.length, 1);
    assert(sent[0]!.includes(material.text));
    assert(!sent[0]!.includes("UNSELECTED"));
    const deck = (await call(teacher, "GET", path)).body as CoursePresentation;
    assert.equal(deck.status, "ready");
    assert.deepEqual(deck.lecture, lecture);
    const update = { revision: deck.revision, theme: "none", lecture: { ...lecture, title: "Revised" } };
    assert.equal((await call(student, "PUT", path, update)).status, 403);
    const writes = await Promise.all([call(teacher, "PUT", path, update), call(teacher, "PUT", path, update)]);
    assert.deepEqual(writes.map(r => r.status).sort(), [200, 400]);
    assert.equal(((await call(teacher, "GET", path)).body as CoursePresentation).title, "Revised");
    await run();
    assert.equal(sent.length, 1);
  });

  test("rejects unrelated PDFs and fails closed for unsupported model references", async () => {
    const { call, store, files, jobs } = setup();
    const { course } = await courseAndExam(call);
    const root = "/courses/" + course.id;
    const link = (await call(teacher, "POST", root + "/materials/upload", { sizeBytes: 8 })).body as { key: string };
    const pdf = { kind: "pdf", title: "Class notes", key: link.key };
    assert.equal((await call(teacher, "POST", root + "/materials", { ...pdf, key: "uploads/other/copy/foo.pdf" })).status, 400);
    assert.equal((await call(teacher, "POST", root + "/materials", pdf)).status, 400);
    await files.put(link.key, new Uint8Array(8), "application/pdf");
    const chosen = (await call(teacher, "POST", root + "/materials", pdf)).body as Material;
    await call(teacher, "POST", root + "/presentations", { ...brief, materials: [{ id: chosen.id, tag: "M1" }] });
    let count = 0;
    const reply = { ...lecture, slides: [{ ...slide, source: "M2" }, lecture.slides[1]] };
    const gateway = new BedrockGateway({ send: async () => {
      count++;
      return { stopReason: "end_turn", output: { message: { role: "assistant", content: [{ text: JSON.stringify(reply) }] } } };
    } } as never, () => "au.anthropic.claude-sonnet-4-6");
    await generatePresentation(jobs[0]!, { store, files, gateway, render: async function* (bytes) { yield { bytes }; } });
    assert.equal(count, 2);
    const deck = await store.presentation(course.id, jobs[0]!.presentationId);
    assert.equal(deck?.status, "failed");
    assert.equal(deck?.lecture, undefined);
  });
});
