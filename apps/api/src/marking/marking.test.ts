import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { z } from "zod";
import {
  Answer,
  Result,
  Rubric,
  StepMark,
  Transcript,
  type GeneratedBy,
  type ModelProposal,
  type Step,
  type Word,
} from "@touchstone/shared";
import { loadFixture } from "../fixtures";
import { checkStep } from "./check-step";
import { computeResult } from "./compute-result";
import { findQuote, normalise } from "./find-quote";
import { MarkingMismatchError, markQuestion } from "./mark-question";

const words = (text: string, confidence = 0.95): Word[] =>
  text.split(/\s+/).map((t, i) => ({ id: `w${i}`, page: 0, line: 0, text: t, confidence }));

const generatedBy: GeneratedBy = { modelId: "test", promptVersion: "mark-v1", at: "2026-12-18T09:00:00Z" };

const step = (over: Partial<Step> = {}): Step => ({
  id: "s1",
  kind: "formula",
  description: "Writes V = IR",
  marks: 2,
  acceptable: [],
  partialAllowed: true,
  source: "scheme",
  ...over,
});

const proposal = (over: Partial<ModelProposal> = {}): ModelProposal => ({
  stepId: "s1",
  verdict: "full",
  marks: 2,
  evidence: { type: "quote", text: "V = IR" },
  confidence: "high",
  mistake: null,
  reason: "Writes Ohm's law.",
  ...over,
});

const check = (p: Partial<ModelProposal>, s: Partial<Step> = {}, answer = "so V = IR here") =>
  checkStep({ step: step(s), proposal: proposal(p), generatedBy, answerWords: words(answer) });

describe("normalise", () => {
  test("unifies case, spacing and look-alike symbols", () => {
    assert.equal(normalise("V = I × R"), normalise("v=i x r"));
    assert.equal(normalise("10 Ω"), "10ohm");
    assert.equal(normalise("a − b"), "a-b");
  });
});

describe("findQuote", () => {
  test("finds an exact quote and returns its word ids", () => {
    const m = findQuote("V = IR", words("so V = IR here"));
    assert.equal(m.found, true);
    assert.deepEqual(m.wordIds, ["w1", "w2", "w3"]);
    assert.equal(m.similarity, 1);
  });

  test("ignores OCR spacing", () => {
    const m = findQuote("V = IR", words("so V=IR here"));
    assert.deepEqual(m.wordIds, ["w1"]);
  });

  test("accepts a small misreading", () => {
    const m = findQuote("heat produced depends on current", words("the heat prodused depends on curent squared"));
    assert.equal(m.found, true);
    assert.deepEqual(m.wordIds, ["w1", "w2", "w3", "w4", "w5"]);
    assert.ok(m.similarity >= 0.85 && m.similarity < 1);
  });

  test("rejects a quote that isn't there", () => {
    const m = findQuote("P = VI", words("so V = IR here"));
    assert.equal(m.found, false);
    assert.deepEqual(m.wordIds, []);
  });

  test("reports the lowest OCR confidence in the match", () => {
    const ws = words("so V = IR");
    ws[3] = { ...ws[3]!, confidence: 0.6 };
    assert.equal(findQuote("V = IR", ws).minOcrConfidence, 0.6);
  });
});

describe("checkStep", () => {
  test("a clean full mark has no flags", () => {
    const m = check({});
    assert.equal(m.marks, 2);
    assert.deepEqual(m.flags, []);
    assert.deepEqual(m.check.wordIds, ["w1", "w2", "w3"]);
    StepMark.parse(m);
  });

  test("quote not found: 0 marks", () => {
    const m = check({ evidence: { type: "quote", text: "P = VI" } });
    assert.equal(m.marks, 0);
    assert.deepEqual(m.flags, ["quote_not_found"]);
  });

  test("no evidence but marks: 0 marks", () => {
    const m = check({ evidence: { type: "none" } });
    assert.equal(m.marks, 0);
    assert.deepEqual(m.flags, ["no_evidence"]);
  });

  test("no evidence and no marks is fine", () => {
    const m = check({ evidence: { type: "none" }, verdict: "none", marks: 0, mistake: "omitted" });
    assert.equal(m.marks, 0);
    assert.deepEqual(m.flags, []);
  });

  test("region evidence keeps the marks for a person to look at", () => {
    const m = check({ evidence: { type: "region", page: 0, box: { x: 0, y: 0, w: 0.5, h: 0.5 } } });
    assert.equal(m.marks, 2);
    assert.deepEqual(m.flags, ["region_evidence"]);
  });

  test("over the step's marks: capped", () => {
    const m = check({ marks: 3 });
    assert.equal(m.marks, 2);
    assert.deepEqual(m.flags, ["over_max"]);
  });

  test("verdict none with marks: 0", () => {
    const m = check({ verdict: "none", marks: 1 });
    assert.equal(m.marks, 0);
    assert.deepEqual(m.flags, ["verdict_mismatch"]);
  });

  test("verdict full with less than full marks: flagged, marks kept", () => {
    const m = check({ verdict: "full", marks: 1 });
    assert.equal(m.marks, 1);
    assert.deepEqual(m.flags, ["verdict_mismatch"]);
  });

  test("verdict partial with full marks: flagged", () => {
    assert.deepEqual(check({ verdict: "partial", marks: 2 }).flags, ["verdict_mismatch"]);
  });

  test("partial on an all-or-nothing step: flagged", () => {
    const m = check({ verdict: "partial", marks: 1 }, { partialAllowed: false });
    assert.equal(m.marks, 1);
    assert.deepEqual(m.flags, ["partial_not_allowed"]);
  });

  test("medium confidence and hard-to-read words: flagged", () => {
    const ws = words("so V = IR here");
    ws[1] = { ...ws[1]!, confidence: 0.5 };
    const m = checkStep({ step: step(), proposal: proposal({ confidence: "medium" }), generatedBy, answerWords: ws });
    assert.equal(m.marks, 2);
    assert.deepEqual(m.flags, ["uncertain", "hard_to_read"]);
  });
});

describe("demo fixture", () => {
  const rubric = loadFixture("demo", "rubric.json", Rubric);
  const transcript = loadFixture("demo", "transcript.json", Transcript);
  const answers = loadFixture("demo", "answers.json", z.array(Answer));
  const expected = loadFixture("demo", "result.json", Result);

  const feedback = Object.fromEntries(expected.questions.flatMap((q) => (q.feedback ? [[q.questionId, q.feedback]] : [])));

  // Re-run every decision from the recorded AI proposals alone.
  const rebuild = (tamper?: (proposals: ModelProposal[], qid: string) => ModelProposal[]) => {
    const stepMarks: Record<string, StepMark[]> = {};
    for (const qr of expected.questions) {
      if (!qr.attempted) continue;
      let proposals = qr.steps.map((s) => s.proposal);
      if (tamper) proposals = tamper(proposals, qr.questionId);
      stepMarks[qr.questionId] = markQuestion({
        question: rubric.questions.find((q) => q.id === qr.questionId)!,
        answer: answers.find((a) => a.questionId === qr.questionId)!,
        transcript,
        marking: { proposals },
        generatedBy: qr.steps[0]!.generatedBy,
      });
    }
    return computeResult({ copyId: expected.copyId, rubric, answers, stepMarks, feedback, computedAt: expected.computedAt });
  };

  test("code reproduces the recorded result exactly", () => {
    assert.deepEqual(Result.parse(rebuild()), expected);
  });

  test("a teacher override changes the total and clears the flag", () => {
    const base = rebuild();
    const q3a = base.questions.find((q) => q.questionId === "q3a")!;
    const flagged = q3a.steps.find((s) => s.flags.length > 0)!;
    const reviewed = { ...flagged, review: { action: "override" as const, marks: 1, by: "t1", at: "2026-12-18T10:00:00Z" } };
    const stepMarks = Object.fromEntries(base.questions.filter((q) => q.attempted).map((q) => [q.questionId, q.steps]));
    stepMarks.q3a = q3a.steps.map((s) => (s.stepId === flagged.stepId ? reviewed : s));
    const after = computeResult({ copyId: base.copyId, rubric, answers, stepMarks, computedAt: base.computedAt });
    assert.equal(after.total, base.total + 0.5);
    assert.equal(after.flaggedCount, 0);
  });

  test("a model reply that skips a step is rejected, not scored as zero", () => {
    assert.throws(() => rebuild((ps, qid) => (qid === "q2" ? ps.slice(1) : ps)), MarkingMismatchError);
  });
});

describe("OR choices (questions 3(a) / 3(b))", () => {
  const rubric = loadFixture("demo", "rubric.json", Rubric);

  /** Marks every step of a question: full marks on region evidence (kept, flagged), or nothing. */
  const markAll = (qid: string, full: boolean) =>
    rubric.questions
      .find((q) => q.id === qid)!
      .steps.map((s) =>
        checkStep({
          step: s,
          proposal: full
            ? proposal({ stepId: s.id, marks: s.marks, evidence: { type: "region", page: 0, box: { x: 0, y: 0, w: 1, h: 1 } } })
            : proposal({ stepId: s.id, marks: 0, verdict: "none", evidence: { type: "none" }, mistake: "omitted" }),
          generatedBy,
          answerWords: [],
        }),
      );

  // Only the OR pair is attempted. 3(b) was written first but earns nothing; 3(a) earns full marks.
  const answers: Answer[] = [
    { copyId: "c", questionId: "q3a", attempted: true, order: 1, text: "", wordIds: [] },
    { copyId: "c", questionId: "q3b", attempted: true, order: 0, text: "", wordIds: [] },
  ];
  const stepMarks = { q3a: markAll("q3a", true), q3b: markAll("q3b", false) };

  test("first_attempted counts the side written first", () => {
    const r = computeResult({ copyId: "c", rubric, answers, stepMarks, computedAt: "2026-12-18T10:00:00Z" });
    assert.equal(r.questions.find((q) => q.questionId === "q3b")!.counted, true);
    assert.equal(r.questions.find((q) => q.questionId === "q3a")!.counted, false);
    assert.equal(r.total, 0);
    assert.equal(r.flaggedCount, 0, "flags on the side that doesn't count don't hold up the copy");
  });

  test("best counts the side with more marks", () => {
    const r = computeResult({ copyId: "c", rubric: { ...rubric, choiceRule: "best" }, answers, stepMarks, computedAt: "2026-12-18T10:00:00Z" });
    assert.equal(r.questions.find((q) => q.questionId === "q3a")!.counted, true);
    assert.equal(r.total, 2);
    assert.equal(r.flaggedCount, 2);
  });
});
