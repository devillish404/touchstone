import type { Flag } from "@touchstone/shared";

/** Plain words for what code flagged. Shown in red pen: each one is a reason the instructor should look. */
export const FLAG_LABEL: Record<Flag, string> = {
  uncertain: "AI unsure",
  hard_to_read: "Hard to read",
  no_evidence: "No evidence, set to 0",
  quote_not_found: "Quote not in answer, set to 0",
  over_max: "Over the step's marks, capped",
  verdict_mismatch: "Verdict and marks disagree",
  partial_not_allowed: "Partial marks not allowed",
  region_evidence: "Points at a drawing: look",
};

export const MISTAKE_LABEL = {
  omitted: "Left out",
  wrong_concept: "Wrong idea",
  calculation_slip: "Calculation slip",
  incomplete: "Incomplete",
  missing_unit: "Missing unit",
} as const;

export const VERDICT_LABEL = { full: "Full marks", partial: "Part marks", none: "No marks" } as const;

export const STEP_KIND_LABEL = {
  formula: "Formula",
  substitution: "Substitution",
  working: "Working",
  answer: "Answer",
  unit: "Unit",
  diagram: "Diagram",
  concept: "Concept",
  point: "Point",
  other: "Step",
} as const;

export const QUESTION_KIND_LABEL = {
  mcq: "MCQ",
  short: "Short answer",
  long: "Long answer",
  numerical: "Numerical",
  case_based: "Case based",
  other: "Question",
} as const;

/** 2.5 → "2½" for handwriting. Display only. */
export function handMarks(n: number) {
  const whole = Math.floor(n);
  const half = n - whole >= 0.5;
  return half ? `${whole === 0 ? "" : whole}½` : String(whole);
}
