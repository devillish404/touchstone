import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Block } from "@aws-sdk/client-textract";
import { z } from "zod";
import { Answer, Copy, Exam, Result, Rubric, Transcript } from "@touchstone/shared";
import { MemoryFiles, getTranscript, keys } from "../data/files";
import { Store } from "../data/store";
import { MemoryTable } from "../data/table";
import { loadFixture } from "../fixtures";
import { FixtureGateway } from "../model";
import { fixtureLookup } from "../model/demo-fixtures";
import type { RenderedPage } from "../pdf/pdf-to-pages";
import { transcriptText } from "./prompts";
import { FixtureReader, wordsFromBlocks } from "./reader";
import { answersFromSplit, locateText, splitProblems } from "./split";
import { failReasonOf, finish, mark, prepare, read, split, type PipelineDeps } from "./steps";

const exam = loadFixture("demo", "exam.json", Exam);
const rubric = loadFixture("demo", "rubric.json", Rubric);
const copyFixture = loadFixture("demo", "copy.json", Copy);
const transcript = loadFixture("demo", "transcript.json", Transcript);
const answers = loadFixture("demo", "answers.json", z.array(Answer));
const expected = loadFixture("demo", "result.json", Result);

const MARKED_AT = new Date("2026-12-18T09:05:30Z"); // when the demo's proposals were recorded

async function demoDeps(): Promise<PipelineDeps & { files: MemoryFiles }> {
  const store = new Store(new MemoryTable());
  const files = new MemoryFiles();
  await store.putExam(exam);
  await store.putRubric(rubric);
  // A freshly uploaded copy: no pages yet.
  await store.putCopy({ ...copyFixture, status: "uploaded", pages: [] });
  await files.put(copyFixture.pdfKey, new TextEncoder().encode("%PDF-1.7 fake"), "application/pdf");
  return {
    store,
    files,
    gateway: new FixtureGateway(fixtureLookup(), () => MARKED_AT),
    reader: new FixtureReader(transcript.words),
    now: () => MARKED_AT,
  };
}

/** Stands in for pdf.js: two blank pages, as the demo copy has. */
async function* twoPages(): AsyncGenerator<RenderedPage> {
  for (const index of [0, 1]) {
    yield { index, width: 1654, height: 2339, contentType: "image/webp", bytes: Buffer.from("webp"), jpeg: Buffer.from("jpeg") };
  }
}

describe("pipeline on the demo copy (fixture mode, no AWS)", () => {
  test("prepare → read → split → mark each → finish reproduces the recorded result", async () => {
    const deps = await demoDeps();
    const ref = { copyId: copyFixture.id, rubricVersion: rubric.version };

    await prepare(deps, ref, twoPages);
    const prepared = (await deps.store.getCopy(ref.copyId))!;
    assert.equal(prepared.status, "reading");
    assert.deepEqual(prepared.pages.map((p) => p.imageKey), [keys.page(ref.copyId, 0), keys.page(ref.copyId, 1)]);
    assert.ok(deps.files.objects.has(keys.ocrPage(ref.copyId, 1)));

    await read(deps, ref);
    assert.deepEqual((await getTranscript(deps.files, ref.copyId)).words, transcript.words);

    const { questionIds } = await split(deps, ref);
    assert.deepEqual(questionIds, ["q1", "q2", "q3a"]);
    assert.deepEqual(await deps.store.getAnswers(ref.copyId), answers);
    assert.equal((await deps.store.getCopy(ref.copyId))!.status, "marking");

    for (const questionId of questionIds) await mark(deps, { ...ref, questionId });

    const done = await finish({ ...deps, now: () => new Date(expected.computedAt) }, ref);
    assert.equal(done.status, "needs_review");
    // Same instants; Date writes milliseconds ("09:05:30.000Z"), the fixture doesn't.
    const sameInstants = (r: unknown) => JSON.parse(JSON.stringify(r).replace(/\.000Z"/g, 'Z"'));
    assert.deepEqual(sameInstants(await deps.store.getResult(ref.copyId)), expected);
  });

  test("a failure is recorded on the copy in plain words", async () => {
    const deps = await demoDeps();
    const error = { Error: "ModelReplyError", Cause: JSON.stringify({ errorMessage: "The mark reply failed its checks" }) };
    await finish(deps, { copyId: copyFixture.id, rubricVersion: 1, error });
    const copy = (await deps.store.getCopy(copyFixture.id))!;
    assert.equal(copy.status, "failed");
    assert.equal(copy.failReason, "ModelReplyError: The mark reply failed its checks");
  });

  test("a copy can't be marked against a rubric that isn't locked", async () => {
    const deps = await demoDeps();
    const draft = { ...rubric, version: 2, status: "draft" as const };
    delete (draft as Partial<Rubric>).lockedAt;
    await deps.store.putRubric(draft);
    await read(deps, { copyId: copyFixture.id, rubricVersion: 2 });
    await assert.rejects(split(deps, { copyId: copyFixture.id, rubricVersion: 2 }), /not locked/);
  });
});

describe("split helpers", () => {
  test("locateText finds an answer despite OCR spacing and small slips", () => {
    const hit = locateText("Heat produced depends on curent H = I²Rt", transcript.words);
    assert.deepEqual(hit.map((w) => w.id), ["p1-w15", "p1-w16", "p1-w17", "p1-w18", "p1-w19", "p1-w20", "p1-w21", "p1-w22"]);
  });

  test("text that isn't in the script isn't placed", () => {
    assert.deepEqual(locateText("Kirchhoff's voltage law says the sum is zero", transcript.words), []);
  });

  test("answers are ordered by where they start in the script, not by question number", () => {
    const { answers: out } = answersFromSplit(
      rubric,
      { answers: [{ questionNumber: "3(a)", attempted: true, text: "Heat produced" }, { questionNumber: "2", attempted: true, text: "V = IR" }] },
      transcript,
    );
    assert.equal(out.find((a) => a.questionId === "q2")!.order, 0);
    assert.equal(out.find((a) => a.questionId === "q3a")!.order, 1);
    assert.equal(out.find((a) => a.questionId === "q1")!.attempted, false);
  });

  test("unknown and repeated question numbers are reported", () => {
    const problems = splitProblems(rubric, {
      answers: [
        { questionNumber: "9", attempted: false, text: "" },
        { questionNumber: "2", attempted: true, text: "x" },
        { questionNumber: "2", attempted: true, text: "y" },
      ],
    });
    assert.equal(problems.length, 2);
  });
});

describe("reader", () => {
  test("Textract lines and words become contract words in reading order", () => {
    const blocks: Block[] = [
      { BlockType: "PAGE", Id: "p" },
      { BlockType: "LINE", Id: "l1", Relationships: [{ Type: "CHILD", Ids: ["a", "b"] }] },
      { BlockType: "LINE", Id: "l2", Relationships: [{ Type: "CHILD", Ids: ["c"] }] },
      { BlockType: "WORD", Id: "a", Text: "V", Confidence: 99, Geometry: { BoundingBox: { Left: 0.1, Top: 0.1, Width: 0.05, Height: 0.02 } } },
      { BlockType: "WORD", Id: "b", Text: "=IR", Confidence: 71.5 },
      { BlockType: "WORD", Id: "c", Text: "R=4", Confidence: 90 },
    ];
    const words = wordsFromBlocks(2, blocks);
    assert.deepEqual(words.map((w) => [w.id, w.line, w.text, w.confidence]), [
      ["p2-w0", 0, "V", 0.99],
      ["p2-w1", 0, "=IR", 0.715],
      ["p2-w2", 1, "R=4", 0.9],
    ]);
    assert.deepEqual(words[0]!.box, { x: 0.1, y: 0.1, w: 0.05, h: 0.02 });
  });

  test("the model sees the transcript as numbered pages of lines", () => {
    const text = transcriptText(transcript);
    assert.match(text, /^--- page 0 ---\n1\. \(c\)\n2\. V = IR/);
    assert.match(text, /--- page 1 ---/);
  });
});

test("failReasonOf copes with a cause that isn't JSON", () => {
  assert.equal(failReasonOf({ Error: "States.Timeout", Cause: "took too long" }), "States.Timeout: took too long");
  assert.equal(failReasonOf(undefined), "Unknown error");
});

describe("rubric drafting (fixture mode)", () => {
  test("drafts the demo rubric for any exam, with ids and step totals checked", async () => {
    const { draftRubric } = await import("./draft-rubric");
    const deps = await demoDeps();
    const paperKey = `uploads/${exam.id}/question_paper/p.pdf`;
    await deps.store.putExam({ ...exam, questionPaperKey: paperKey });
    await deps.files.put(paperKey, new TextEncoder().encode("%PDF-1.7"), "application/pdf");
    await deps.store.putRubric({ id: "r2", examId: exam.id, version: 2, status: "drafting", choiceRule: "first_attempted", questions: [], createdAt: "2026-12-18T09:00:00Z" });
    const drafted = await draftRubric(deps, { examId: exam.id, version: 2 }, twoPages);
    assert.equal(drafted.status, "draft");
    assert.deepEqual(drafted.questions.map((q) => q.number), rubric.questions.map((q) => q.number));
    assert.equal(drafted.questions[1]!.steps[0]!.id, "q2-s1");
  });

  test("a draft whose steps don't add up is reported, so the model can fix it", async () => {
    const { draftProblems } = await import("./draft-rubric");
    const problems = draftProblems({
      questions: [{ number: "1", section: null, kind: "short", text: "?", topic: "t", maxMarks: 2, choiceGroup: null, steps: [{ kind: "point", description: "x", marks: 1, acceptable: [], partialAllowed: false, source: "ai_suggested" }] }],
    });
    assert.deepEqual(problems, ["Question 1: steps add up to 1, but it is worth 2"]);
  });
});
