// Run with node --import tsx --test docs/audit/grading-cases.mjs on the v2 branch.
// These are acceptance tests for the audit recommendations. Failures on 16a1819
// are expected. All data stays in memory. No AWS credentials or services are used.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Heatmap, Rubric, rubricMaxMarks } from "@touchstone/shared";
import { MemoryFiles, putTranscript } from "../../apps/api/src/data/files.ts";
import { Store } from "../../apps/api/src/data/store.ts";
import { MemoryTable } from "../../apps/api/src/data/table.ts";
import { makeHandlers } from "../../apps/api/src/http/handlers.ts";
import { route } from "../../apps/api/src/http/router.ts";
import { checkStep } from "../../apps/api/src/marking/check-step.ts";
import { computeHeatmap } from "../../apps/api/src/marking/analytics.ts";
import { FixtureGateway } from "../../apps/api/src/model/fixture.ts";
import { fixtureLookup } from "../../apps/api/src/model/demo-fixtures.ts";
import { makeTestPdf } from "../../apps/api/src/pdf/make-test-pdf.ts";
import { pdfToPages } from "../../apps/api/src/pdf/pdf-to-pages.ts";
import { draftRubric } from "../../apps/api/src/pipeline/draft-rubric.ts";
import { FixtureReader } from "../../apps/api/src/pipeline/reader.ts";
import { finish, mark, prepare, read, split } from "../../apps/api/src/pipeline/steps.ts";

function demo(name) {
  return JSON.parse(readFileSync(new URL("../../fixtures/demo/" + name + ".json", import.meta.url), "utf8")).data;
}
const exam = demo("exam");
const rubric = demo("rubric");
const copy = demo("copy");
const result = demo("result");
const transcript = demo("transcript");
const teacher = { id: exam.ownerId, role: "teacher", email: "teacher@example.com" };
const student = { id: copy.studentId, role: "student", email: "student@example.com" };
const ref = { copyId: copy.id, rubricVersion: rubric.version };
const now = () => new Date("2026-12-18T10:00:00Z");
const noop = async () => {};
const base = "/exams/" + exam.id;
const detail = "/copies/" + copy.id;

async function setup(lookup = fixtureLookup()) {
  const store = new Store(new MemoryTable());
  const files = new MemoryFiles();
  await store.putExam(exam);
  await store.putRubric(rubric);
  await store.putCopy({ ...copy, status: "reading" });
  await putTranscript(files, transcript);
  const handlers = makeHandlers({ store, files, now, startPipeline: noop, startDraft: noop });
  const call = (method, path, body, caller = teacher) =>
    route(handlers, { caller, method, path, body: JSON.stringify(body) });
  return { store, files, call, gateway: new FixtureGateway(lookup, now), reader: new FixtureReader(transcript.words), now };
}

async function run(deps, job = ref) {
  const { questionIds } = await split(deps, job);
  for (const questionId of questionIds) await mark(deps, { ...job, questionId });
  const { status } = await finish(deps, job);
  return { status, result: await deps.store.getResult(job.copyId) };
}

async function graded() {
  const deps = await setup();
  const first = await run(deps);
  assert.equal(first.result.total, 5);
  assert.equal(first.result.flaggedCount, 1);
  return deps;
}

test("The saved rubric gives 5/6 and one review. The teacher can approve and release it.", async () => {
  const { call } = await graded();
  const reviewed = await call("PUT", detail + "/steps/q3a-s1/review", { action: "approve" });
  assert.equal(reviewed.body.flaggedCount, 0);
  assert.equal((await call("POST", base + "/release")).status, 200);
  const report = await call("GET", detail, undefined, student);
  assert.equal(report.body.result.total, 5);
});

test("A synthetic two-page PDF reaches review with the saved rubric and recorded model replies.", async () => {
  const deps = await setup();
  const pages = copy.pages.map(({ index }) => {
    const lines = new Map();
    for (const w of transcript.words.filter(w => w.page === index)) {
      lines.set(w.line, [...(lines.get(w.line) ?? []), w.text]);
    }
    return { lines: [...lines.values()].map(line => line.join(" ")) };
  });
  const pdf = await makeTestPdf(pages);
  await deps.store.putEnrolment({ studentId: student.id, courseId: exam.courseId, joinedAt: now().toISOString() });
  const link = await deps.call("POST", base + "/uploads", {
    purpose: "copy", fileName: "synthetic.pdf", contentType: "application/pdf", sizeBytes: pdf.byteLength,
  });
  assert.equal(link.status, 200);
  await deps.files.put(link.body.key, pdf, "application/pdf");
  const created = await deps.call("POST", base + "/copies", { pdfKey: link.body.key, studentId: student.id });
  assert.equal(created.status, 200);
  // Invoke the same steps in process. Only rendering and the grading logic are real.
  const job = { copyId: created.body.id, rubricVersion: rubric.version };
  await prepare(deps, job, bytes => pdfToPages(bytes, { ocrJpeg: true }));
  await read(deps, job);
  const outcome = await run(deps, job);
  assert.equal(outcome.status, "needs_review");
  assert.equal(outcome.result.total, 5);
  const report = await deps.call("GET", "/copies/" + job.copyId);
  assert.equal(report.body.pageUrls.length, 2);
  assert.equal(report.body.result.flaggedCount, 1);
});

test("The recorded rubric draft can be locked and used with the recorded answers.", async () => {
  const deps = await setup();
  await deps.store.putRubric({ ...rubric, status: "drafting", lockedAt: undefined, questions: [] });
  await deps.files.put(exam.questionPaperKey, "stub", "application/pdf");
  // This isolates the ID mapping. Page rendering is covered separately by the repo.
  const draft = await draftRubric(deps, { examId: exam.id, version: 1 }, async function* () {
    yield { bytes: new Uint8Array([1]) };
  });
  assert.equal(draft.status, "draft");
  assert.equal((await deps.call("POST", base + "/rubric/lock")).status, 200);
  const marked = await run(deps);
  assert.equal(marked.result.total, result.total);
  assert.equal(marked.result.flaggedCount, result.flaggedCount);
});

test("A non-empty transcript and an empty split cannot produce a final zero.", async () => {
  const deps = await setup(() => ({ answers: [] }));
  let outcome;
  try {
    outcome = await run(deps);
  } catch (error) {
    if (error.name === "ModelReplyError" && error.task === "split") return;
    throw error;
  }
  assert.notEqual(outcome.status, "marked", JSON.stringify({ status: outcome.status, total: outcome.result?.total, flags: outcome.result?.flaggedCount }));
});

test("A quote on Q1 cannot earn a mark on an unlocated Q2.", async () => {
  const recorded = fixtureLookup();
  const deps = await setup((task, key) => {
    const raw = structuredClone(recorded(task, key));
    if (task === "split") {
      for (const answer of raw.answers) {
        answer.attempted = ["1", "2"].includes(answer.questionNumber);
        answer.text = answer.questionNumber === "1" ? "V = IR" :
          answer.questionNumber === "2" ? "Resistance using a different unlocated explanation" : "";
      }
    }
    return raw;
  });
  // In this synthetic script the formula is written only against Q1.
  const words = ["1.", "V", "=", "IR", "2.", "Skipped"].map((text, i) =>
    ({ id: "w" + i, text, line: i < 4 ? 0 : 1, page: 0, confidence: 1 }));
  await putTranscript(deps.files, { ...transcript, words });
  let ids;
  try {
    ids = await split(deps, ref);
  } catch (error) {
    if (error.name === "ModelReplyError" && error.task === "split") return;
    throw error;
  }
  if (!ids.questionIds.includes("q2")) return;
  await mark(deps, { ...ref, questionId: "q2" });
  const [q2] = await deps.store.listQuestionMarks(copy.id);
  const formula = q2.steps.find(s => s.stepId === "q2-s1");
  assert.ok(formula.marks === 0 || formula.flags.length > 0, JSON.stringify(formula.check));
});

for (const [actual, quote] of [["R = 40", "R = 4"], ["R = V/I = 12/8", "R = V/I = 12/3"]]) {
  test("The quote " + quote + " cannot pass without review when the scan says " + actual + ".", () => {
    const stepIndex = quote === "R = 4" ? 2 : 1;
    const { proposal, generatedBy } = result.questions[1].steps[stepIndex];
    const checked = checkStep({
      step: rubric.questions[1].steps[stepIndex], proposal, generatedBy,
      answerWords: actual.split(" ").map((text, i) => ({ id: "w" + i, line: 0, page: 0, text, confidence: 1 })),
    });
    assert.ok(checked.marks === 0 || checked.flags.length > 0, JSON.stringify({ marks: checked.marks, flags: checked.flags }));
  });
}

test("Release waits for the one outstanding review.", async () => {
  const { call } = await graded();
  const response = await call("POST", base + "/release");
  const report = await call("GET", detail, undefined, student);
  assert.ok(response.status >= 400 && !report.body.result, JSON.stringify({ status: response.status, outstanding: report.body.result?.flaggedCount }));
});

test("The exam maximum cannot diverge from its locked six-mark rubric.", async () => {
  const { call } = await setup();
  const edited = await call("PATCH", base, { maxMarks: 10 });
  assert.ok(edited.status >= 400 || edited.body.maxMarks === rubricMaxMarks(rubric),
    JSON.stringify({ status: edited.status, maxMarks: edited.body.maxMarks }));
});

test("The instructor's correction cannot improve the recorded model benchmark.", async () => {
  const { call } = await graded();
  const saved = await call("PUT", detail + "/teacher-marks", { split: "test", marks: [{ questionId: "q3a", marks: 2 }] });
  assert.equal(saved.status, 200);
  const score = async () => (await call("GET", base + "/agreement")).body.overall.exact;
  const before = await score();
  const review = await call("PUT", detail + "/steps/q3a-s1/review", { action: "override", marks: 1 });
  assert.equal(review.body.total, 5.5);
  assert.equal(await score(), before);
});

test("Parallel teacher edits both persist or one is rejected as stale.", async () => {
  const { call, store } = await graded();
  const replies = await Promise.all(["q2-s3", "q3a-s1"].map(step =>
    call("PUT", detail + "/steps/" + step + "/review", { action: "override", marks: 1 })));
  const accepted = replies.filter(r => r.status === 200).length;
  const final = await store.getResult(copy.id);
  assert.ok(accepted >= 1);
  assert.equal(final.questions.flatMap(q => q.steps).filter(s => s.review).length, accepted);
});

test("Full marks after review do not carry the previous deduction as feedback.", async () => {
  const { call } = await graded();
  const reviewed = await call("PUT", detail + "/steps/q3a-s1/review", { action: "override", marks: 1 });
  const q = reviewed.body.questions.find(q => q.questionId === "q3a");
  assert.equal(q.marks, q.maxMarks);
  assert.notEqual(q.feedback, result.questions.find(q => q.questionId === "q3a").feedback);
});

test("An optional feedback outage does not lose the checked marks.", async () => {
  const recorded = fixtureLookup();
  const deps = await setup((task, key) => task === "feedback" ? undefined : recorded(task, key));
  const marked = await run(deps);
  assert.equal(marked.result.total, 5);
});

test("A question number used twice is rejected when the split uses numbers as keys.", () => {
  const duplicate = structuredClone(rubric);
  duplicate.questions[1].number = duplicate.questions[0].number;
  assert.equal(Rubric.safeParse(duplicate).success, false);
});

test("Class totals can exceed the maximum for an individual script.", () => {
  const sample = structuredClone(rubric);
  const q = sample.questions[0];
  q.maxMarks = q.steps[0].marks = 20;
  sample.questions = [q];
  const checked = Rubric.parse(sample);
  const scripts = Array.from({ length: 51 }, (_, i) => ({
    ...result, copyId: "s" + i, maxTotal: 20, total: 0, flaggedCount: 0,
    questions: [{ questionId: q.id, counted: true, attempted: false, steps: [], marks: 0, maxMarks: 20, needsReview: false }],
  }));
  const heatmap = computeHeatmap(checked, scripts, now().toISOString());
  assert.equal(heatmap.weakTopics[0].maxMarks, 1020);
  assert.equal(Heatmap.safeParse(heatmap).success, true);
});

test("A late draft must not replace the rubric the teacher locked while it ran.", async () => {
  const deps = await setup();
  await deps.store.putRubric({ ...rubric, status: "drafting", lockedAt: undefined, questions: [] });
  await deps.files.put(exam.questionPaperKey, "stub", "application/pdf");
  let locked = false;
  await draftRubric(deps, { examId: exam.id, version: 1 }, async function* () {
    const saved = await deps.call("PUT", base + "/rubric", { choiceRule: rubric.choiceRule, questions: rubric.questions });
    if (saved.status === 200) locked = (await deps.call("POST", base + "/rubric/lock")).status === 200;
    yield { bytes: new Uint8Array([1]) };
  });
  if (locked) assert.equal((await deps.store.getRubric(exam.id, 1)).status, "locked");
});

test("Two concurrent uploads have different labels.", async () => {
  const { call, files, store } = await setup();
  const requests = [];
  for (const studentId of ["s1", "s2"]) {
    await store.putEnrolment({ studentId, courseId: exam.courseId, joinedAt: now().toISOString() });
    const pdfKey = "uploads/" + exam.id + "/copy/" + studentId + ".pdf";
    await files.put(pdfKey, "%PDF-1.7 stub", "application/pdf");
    requests.push({ studentId, pdfKey });
  }
  const responses = await Promise.all(requests.map(r => call("POST", base + "/copies", r)));
  assert.deepEqual(responses.map(r => r.status), [200, 200]);
  const labels = responses.map(r => r.body.label);
  assert.equal(new Set(labels).size, 2, JSON.stringify(labels));
});

test("A re-mark after release cannot silently replace the approved result.", async () => {
  const deps = await graded();
  const corrected = await deps.call("PUT", detail + "/steps/q3a-s1/review", { action: "override", marks: 1 });
  assert.equal(corrected.body.total, 5.5);
  assert.equal((await deps.call("POST", base + "/release")).status, 200);
  const restart = await deps.call("POST", detail + "/remark");
  if (restart.status === 409) return;
  assert.equal(restart.status, 200);
  await run(deps);
  const after = await deps.call("GET", detail, undefined, student);
  assert.ok(!after.body.result || (after.body.result.total === 5.5 && after.body.result.flaggedCount === 0),
    JSON.stringify({ published: after.body.result?.total, flags: after.body.result?.flaggedCount }));
});
