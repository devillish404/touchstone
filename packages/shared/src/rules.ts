import type { Rubric } from "./rubric";
import type { StepMark } from "./marks";

/**
 * Small pure helpers both sides need to agree on. The marking rules
 * themselves (evidence check, capping, flagging, totals) live in the API;
 * they are described in docs/CONTRACT.md.
 */

/** The paper's total: each "OR" choice group counts once. Must equal Exam.maxMarks before locking. */
export function rubricMaxMarks(rubric: Pick<Rubric, "questions">): number {
  const seenGroups = new Set<string>();
  let total = 0;
  for (const q of rubric.questions) {
    if (q.choiceGroup) {
      if (seenGroups.has(q.choiceGroup)) continue;
      seenGroups.add(q.choiceGroup);
    }
    total += q.maxMarks;
  }
  return total;
}

/** The teacher's override wins; otherwise the mark code decided. */
export function finalStepMarks(step: Pick<StepMark, "marks" | "review">): number {
  return step.review?.action === "override" && step.review.marks !== undefined ? step.review.marks : step.marks;
}

/** A step waits for the teacher if it has a flag and no review yet. */
export function stepNeedsReview(step: Pick<StepMark, "flags" | "review">): boolean {
  return step.flags.length > 0 && step.review === undefined;
}
