import { test } from "node:test";
import assert from "node:assert/strict";
import { Rubric, type Transcript, type Question } from "@touchstone/shared";
import { keyProposal, labelledAnswers } from "./economy";
import { draftFromLines } from "./structured-draft";
import { markQuestion } from "../marking/mark-question";

const now = "2026-12-18T00:00:00Z";
function scan(...lines: string[]): Transcript {
  return {
    copyId: "sample",
    createdAt: now,
    source: "textract",
    words: lines.flatMap((s, line) => s.split(" ").map((text, i) => ({ id: "w" + line + "-" + i, text, line, page: 0, confidence: 0.99 }))),
  };
}
const questions: Question[] = [1, 2].map((n) => ({
  id: "q" + n,
  number: String(n),
  kind: "mcq",
  exactAnswers: ["B"],
  topic: "Units",
  maxMarks: 1,
  text: "Which unit?",
  steps: [{ id: "s" + n, kind: "answer", description: "Ampere", marks: 1, acceptable: [], partialAllowed: false, source: "teacher" }],
}));
const rubric = Rubric.parse({
  id: "r",
  examId: "e",
  createdAt: now,
  lockedAt: now,
  version: 1,
  choiceRule: "first_attempted",
  status: "locked",
  questions,
});
test("repeated answers keep separate words even when written out of order", () => {
  const t = scan("Q2 B", "Q1 B");
  const spans = labelledAnswers(rubric, t)!;
  assert.deepEqual(
    spans.map((a) => [a.questionId, a.wordIds]),
    [
      ["q2", ["w0-1"]],
      ["q1", ["w1-1"]],
    ],
  );
  const question = questions[0]!;
  const [checked] = markQuestion({
    question,
    answer: spans[1]!,
    transcript: t,
    marking: keyProposal(question, [t.words[3]!])!,
    generatedBy: { at: now, modelId: "locked-key", promptVersion: "rules-1" },
  });
  assert.equal(checked!.marks, 1);
  assert.deepEqual(checked!.check.wordIds, ["w1-1"]);
  assert.deepEqual(checked!.flags, []);
});
test("missing, duplicated, fused and uncertain labels cannot silently earn a mark", () => {
  const uncertain = scan("Q1 A", "Q2 B");
  uncertain.words[0]!.confidence = 0.94;
  for (const t of [scan("Q1 B"), scan("Q1 B", "Q1 A"), scan("Q1A", "Q2 B"), scan("Q3 B", "Q2 A"), uncertain]) {
    assert.equal(labelledAnswers(rubric, t), undefined);
  }
  assert.equal(labelledAnswers({ ...rubric, questions: questions.slice(0, 1) }, scan("B")), undefined);
  assert.equal(Rubric.safeParse({ ...rubric, questions: questions.map((q) => ({ ...q, number: "1" })) }).success, false);
});
test("only whole, confident keys score automatically", () => {
  const q = questions[0]!;
  const mark = (s: string, confidence = 0.99) =>
    keyProposal(
      q,
      scan(s).words.map((w) => ({ ...w, confidence })),
    )!.proposals[0]!;
  for (const text of ["not B", "B or C", "b", "B."]) {
    assert.equal(mark(text).confidence, "low");
    assert.equal(mark(text).marks, 0);
  }
  assert.equal(mark("B", 0.8).marks, 0);
  assert.equal(mark("A").confidence, "high");
  assert.equal(mark("A").marks, 0);
  assert.equal(keyProposal({ ...q, steps: [{ ...q.steps[0]!, partialAllowed: true }] }, scan("B").words), undefined);
});
test("a scheme can supply weighted criteria but never silently enables automatic grading", () => {
  const qs = draftFromLines(
    scan("Science quiz", "1. Find the current (3 marks)", "2. State the unit (1 mark)").words,
    scan("1. Award 1 mark for the equation. Award 2 marks for the result.").words,
  );
  assert.deepEqual(
    qs[0]?.steps.map((s) => s.marks),
    [1, 2],
  );
  assert.equal(qs[0]?.exactAnswers, undefined);
  assert.match(qs[1]!.steps[0]!.description, /Enter the marking criteria/);
  assert.throws(() => draftFromLines(scan("1. First set", "1. Second set").words, []), /Duplicate/);
});
