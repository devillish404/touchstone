import {
  finalStepMarks,
  rubricMaxMarks,
  stepNeedsReview,
  type Answer,
  type Question,
  type QuestionResult,
  type Result,
  type Rubric,
  type StepMark,
} from "@touchstone/shared";

/**
 * Adds up a copy (docs/CONTRACT.md, "Marking rules", "Then:").
 * Run after marking and again after every teacher review. Totals come only from here.
 */
export function computeResult(input: {
  copyId: string;
  rubric: Rubric;
  answers: readonly Answer[];
  /** The checked step marks of each attempted question, keyed by question id. */
  stepMarks: Readonly<Record<string, readonly StepMark[]>>;
  /** Student feedback per question id, if any. */
  feedback?: Readonly<Record<string, string>>;
  computedAt: string;
}): Result {
  const { rubric, answers, stepMarks, feedback = {} } = input;
  const answerOf = new Map(answers.map((a) => [a.questionId, a]));

  const questions: QuestionResult[] = rubric.questions.map((q) => {
    const attempted = answerOf.get(q.id)?.attempted ?? false;
    const steps = attempted ? inRubricOrder(q, stepMarks[q.id] ?? []) : [];
    const result: QuestionResult = {
      questionId: q.id,
      attempted,
      counted: true, // settled below for "OR" choices
      steps,
      marks: steps.reduce((sum, s) => sum + finalStepMarks(s), 0),
      maxMarks: q.maxMarks,
      needsReview: steps.some(stepNeedsReview),
    };
    const text = feedback[q.id];
    if (text !== undefined) result.feedback = text;
    return result;
  });

  // "OR" choices: exactly one side of each group counts.
  const groups = new Map<string, number[]>(); // group -> indexes into rubric.questions, in rubric order
  rubric.questions.forEach((q, i) => {
    if (q.choiceGroup) groups.set(q.choiceGroup, [...(groups.get(q.choiceGroup) ?? []), i]);
  });
  for (const sides of groups.values()) {
    const winner = pickCountedSide(sides, questions, answerOf, rubric);
    for (const i of sides) questions[i]!.counted = i === winner;
  }

  const counted = questions.filter((q) => q.counted);
  return {
    copyId: input.copyId,
    examId: rubric.examId,
    rubricId: rubric.id,
    rubricVersion: rubric.version,
    questions,
    total: counted.reduce((sum, q) => sum + q.marks, 0),
    maxTotal: rubricMaxMarks(rubric),
    // Only counted questions can hold up a copy: a flag on the side that doesn't count changes nothing.
    flaggedCount: counted.reduce((n, q) => n + q.steps.filter(stepNeedsReview).length, 0),
    computedAt: input.computedAt,
  };
}

function pickCountedSide(
  sides: readonly number[],
  questions: readonly QuestionResult[],
  answerOf: ReadonlyMap<string, Answer>,
  rubric: Rubric,
): number {
  const attempted = sides.filter((i) => questions[i]!.attempted);
  if (attempted.length === 0) return sides[0]!; // neither answered: the first side counts, with 0
  // First attempted = lowest position in the script; without positions, rubric order.
  const byOrder = [...attempted].sort(
    (a, b) => (answerOf.get(questions[a]!.questionId)?.order ?? a) - (answerOf.get(questions[b]!.questionId)?.order ?? b),
  );
  if (rubric.choiceRule === "first_attempted") return byOrder[0]!;
  // best: most marks; on a tie, the first attempted.
  return byOrder.reduce((best, i) => (questions[i]!.marks > questions[best]!.marks ? i : best));
}

/**
 * The question's step marks in rubric order. Every step must be marked exactly
 * once, and nothing else: a gap here is a bug, never a silent zero.
 */
function inRubricOrder(q: Question, steps: readonly StepMark[]): StepMark[] {
  const byId = new Map(steps.map((s) => [s.stepId, s]));
  const ordered = q.steps.map((s) => byId.get(s.id));
  if (byId.size !== steps.length || steps.length !== q.steps.length || ordered.some((s) => s === undefined)) {
    const expected = q.steps.map((s) => s.id).join(", ");
    const got = steps.map((s) => s.stepId).join(", ");
    throw new Error(`Question ${q.id}: expected marks for steps [${expected}], got [${got}]`);
  }
  return ordered as StepMark[];
}
