import type { Confidence, Flag, Mistake, StepMark, Verdict } from "@touchstone/shared";
import { finalStepMarks, stepNeedsReview } from "@touchstone/shared";
import { Badge } from "@touchstone/ui/components/badge";

/** Display helpers for marks. Wording only: every number shown comes from the API's results. */

export function formatMarks(n: number | undefined): string {
  if (n === undefined) return "–";
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export const verdictLabel: Record<Verdict, string> = {
  full: "Full marks",
  partial: "Part marks",
  none: "No marks",
};

export const mistakeLabel: Record<Mistake, string> = {
  omitted: "Left out",
  wrong_concept: "Wrong concept",
  calculation_slip: "Calculation slip",
  incomplete: "Incomplete",
  missing_unit: "Missing unit",
};

export const flagLabel: Record<Flag, string> = {
  uncertain: "Model unsure",
  hard_to_read: "Hard to read",
  no_evidence: "No evidence",
  quote_not_found: "Quote not in answer",
  over_max: "Capped at step marks",
  verdict_mismatch: "Verdict and marks disagree",
  partial_not_allowed: "Part marks not allowed",
  region_evidence: "Diagram: please check",
};

export const confidenceLabel: Record<Confidence, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
};

/** The verdict that matches the final mark (after any teacher override). */
export function stepVerdict(step: StepMark, maxMarks: number): Verdict {
  const marks = finalStepMarks(step);
  if (marks <= 0) return "none";
  if (marks >= maxMarks) return "full";
  return "partial";
}

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return <Badge variant={verdict}>{verdictLabel[verdict]}</Badge>;
}

export function ReviewBadge({ step }: { step: StepMark }) {
  if (step.review) {
    return <Badge variant="outline">{step.review.action === "override" ? "Changed by teacher" : "Approved by teacher"}</Badge>;
  }
  if (stepNeedsReview(step)) return <Badge variant="flag">Needs your check</Badge>;
  return null;
}
