import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Word, type Rubric } from "@touchstone/shared";
import { MemoryFiles, getTranscript, keys } from "../data/files";
import { Store } from "../data/store";
import { MemoryTable } from "../data/table";
import { StubGateway, answers, copy as sampleCopy, exam, proposals, rubric, transcript } from "../testing/sample";
import type { RenderedPage } from "../pdf/pdf-to-pages";
import { transcriptText } from "./prompts";
import { BedrockReader, CLEAR, ILLEGIBLE, UNCLEAR, wordsFromLines } from "./reader";
import { answersFromSplit, locateText, splitProblems } from "./split";
import { failReasonOf, finish, mark, prepare, read, split, type PipelineDeps } from "./steps";

const NOW = new Date("2026-12-18T09:05:30Z");

/** The sample copy just uploaded, a reader that returns its words, and a model that returns the sample proposals. */
async function sampleDeps(): Promise<PipelineDeps & { files: MemoryFiles }> {
  const store = new Store(new MemoryTable());
  const files = new MemoryFiles();
  await store.putExam(exam);
  await store.putRubric(rubric);
  await store.putCopy(sampleCopy);
  await files.put(sampleCopy.pdfKey, new TextEncoder().encode("%PDF-1.7 fake"), "application/pdf");
  return {
    store,
    files,
    gateway: new StubGateway((r) => {
      if (r.task === "split")
        return { answers: answers.map((a) => ({ questionNumber: rubric.questions.find((q) => q.id === a.questionId)!.number, attempted: a.attempted, text: a.text })) };
      if (r.task === "draft_rubric")
        return {
          questions: rubric.questions.map(({ id: _id, section, choiceGroup, exactAnswers: _keys, ...q }) => ({
            ...q,
            section: section ?? null,
            choiceGroup: choiceGroup ?? null,
            steps: q.steps.map(({ id: _step, ...s }) => s),
          })),
        };
      return { proposals: proposals[r.assessment!.question.id] };
    }),
    reader: { source: "bedrock", readPage: async ({ index }) => transcript.words.filter((w) => w.page === index) },
    now: () => NOW,
  };
}

const READY = { ruled: Buffer.from("ruled"), ink: { cols: 4, rows: 4, cells: new Uint8Array(16) } };

/** Stands in for pdf.js: two blank pages. */
async function* twoPages(): AsyncGenerator<RenderedPage> {
  for (const index of [0, 1]) {
    yield { index, width: 1654, height: 2339, contentType: "image/webp", bytes: Buffer.from("webp"), reading: READY };
  }
}

describe("pipeline (no AWS)", () => {
  test("prepare → read → split → mark each → finish gives a checked result", async () => {
    const deps = await sampleDeps();
    const ref = { copyId: sampleCopy.id, rubricVersion: rubric.version };

    await prepare(deps, ref, twoPages);
    const prepared = (await deps.store.getCopy(ref.copyId))!;
    assert.equal(prepared.status, "reading");
    assert.deepEqual(prepared.pages.map((p) => p.imageKey), [keys.page(ref.copyId, 0), keys.page(ref.copyId, 1)]);
    assert.ok(deps.files.objects.has(keys.ruledPage(ref.copyId, 1)));

    await read(deps, ref);
    assert.deepEqual((await getTranscript(deps.files, ref.copyId)).words, transcript.words);

    const { questionIds } = await split(deps, ref);
    // 3(b) has no answer in the script, so a person is asked to look rather than scoring it silently.
    assert.deepEqual(questionIds, ["q1", "q2", "q3a", "q3b"]);
    assert.deepEqual((await deps.store.getAnswers(ref.copyId)).slice(0, 3), answers.slice(0, 3));
    assert.equal((await deps.store.getCopy(ref.copyId))!.status, "marking");

    for (const questionId of questionIds) await mark(deps, { ...ref, questionId });

    const done = await finish(deps, ref);
    assert.equal(done.status, "needs_review");
    const result = (await deps.store.getResult(ref.copyId))!;
    assert.deepEqual([result.total, result.maxTotal, result.flaggedCount], [5, 6, 1]);
    assert.equal(result.questions.find((q) => q.questionId === "q2")!.feedback, "The unit is missing.");
  });

  test("a failure is recorded on the copy in plain words", async () => {
    const deps = await sampleDeps();
    const error = { Error: "ModelReplyError", Cause: JSON.stringify({ errorMessage: "The mark reply failed its checks" }) };
    await finish(deps, { copyId: sampleCopy.id, rubricVersion: 1, error });
    const copy = (await deps.store.getCopy(sampleCopy.id))!;
    assert.equal(copy.status, "failed");
    assert.equal(copy.failReason, "ModelReplyError: The mark reply failed its checks");
  });

  test("a copy can't be marked against a rubric that isn't locked", async () => {
    const deps = await sampleDeps();
    const draft = { ...rubric, version: 2, status: "draft" as const };
    delete (draft as Partial<Rubric>).lockedAt;
    await deps.store.putRubric(draft);
    await read(deps, { copyId: sampleCopy.id, rubricVersion: 2 });
    await assert.rejects(split(deps, { copyId: sampleCopy.id, rubricVersion: 2 }), /not locked/);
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
  const blank = { cols: 100, rows: 141, cells: new Uint8Array(14100) };
  const page = { index: 2, ruled: new Uint8Array([1]), ink: blank };
  const line = (text: string, unclear: string[] = [], middle = 20) => ({ text, unclear, middle });

  test("lines become contract words: in order, doubtful ones marked, no boxes without ink", () => {
    const words = wordsFromLines(2, [line("V =IR", ["=IR"]), line("  "), line("R=4 [illegible]", [], 22)], blank);
    assert.deepEqual(words.map((w) => [w.id, w.line, w.text, w.confidence]), [
      ["p2-w0", 0, "V", CLEAR],
      ["p2-w1", 0, "=IR", UNCLEAR],
      ["p2-w2", 1, "R=4", CLEAR],
      ["p2-w3", 1, "[illegible]", ILLEGIBLE],
    ]);
    for (const w of words) assert.equal(Word.parse(w).box, undefined);
  });

  test("a doubt that matches no word makes the whole line doubtful", () => {
    assert.deepEqual(wordsFromLines(0, [line("R = 4", ["R=4"])], blank).map((w) => w.confidence), [UNCLEAR, UNCLEAR, UNCLEAR]);
  });

  test("a throttled page or a dropped connection is tried again; any other error is not", async () => {
    let calls = 0;
    const failing = (name: string, times: number) =>
      new BedrockReader(new StubGateway((r) => {
        assert.equal(r.task, "transcribe");
        if (calls++ < times) throw Object.assign(new Error(name), name.startsWith("E") ? { code: name } : { name });
        return { lines: [line("V = IR")] };
      }), async () => {});
    assert.equal((await failing("ThrottlingException", 2).readPage(page)).length, 3);
    assert.equal(calls, 3);
    calls = 0;
    assert.equal((await failing("ECONNRESET", 1).readPage(page)).length, 3);
    calls = 0;
    await assert.rejects(failing("AccessDeniedException", 1).readPage(page), /AccessDenied/);
    assert.equal(calls, 1);
  });

  test("pages read at the same time still come out in page order", async () => {
    const deps = await sampleDeps();
    const ref = { copyId: sampleCopy.id, rubricVersion: rubric.version };
    await prepare(deps, ref, async function* () {
      for (let index = 0; index < 7; index++) yield { index, width: 10, height: 10, contentType: "image/webp", bytes: Buffer.from("w"), reading: READY };
    });
    deps.reader = {
      source: "bedrock",
      readPage: async ({ index }) => {
        await new Promise((r) => setTimeout(r, 14 - index * 2)); // later pages finish first
        return [{ id: "p-w0", page: index, line: 0, text: `page${index}`, confidence: CLEAR }];
      },
    };
    await read(deps, ref);
    const { words } = await getTranscript(deps.files, ref.copyId);
    assert.deepEqual(words.map((w) => w.text), [0, 1, 2, 3, 4, 5, 6].map((i) => `page${i}`));
    assert.equal(new Set(words.map((w) => w.id)).size, 7);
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

describe("rubric drafting", () => {
  test("turns the model's draft into a rubric, with ids and step totals checked", async () => {
    const { draftRubric } = await import("./draft-rubric");
    const deps = await sampleDeps();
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
