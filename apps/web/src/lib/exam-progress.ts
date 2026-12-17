import type { CopySummary, Exam, Rubric } from "@/lib/data";

/**
 * Where an exam stands, for display only. Every number here is a count of
 * records the API returned; no marks or totals are worked out in the web app.
 */
export type StageKey = "paper" | "rubric" | "copies" | "review" | "results";

export type Stage = {
  key: StageKey;
  label: string;
  detail: string;
  done: boolean;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function examStages(exam: Exam, rubric: Rubric | undefined, copies: CopySummary[]): Stage[] {
  const flagged = copies.reduce((n, c) => n + (c.flaggedCount ?? 0), 0);
  const marked = copies.filter((c) => c.copy.status === "marked" || c.copy.status === "needs_review").length;
  const inPipeline = copies.filter((c) => ["uploaded", "reading", "marking"].includes(c.copy.status)).length;

  const rubricDetail: Record<Rubric["status"], string> = {
    drafting: "AI is drafting",
    draft: `Draft v${rubric?.version ?? 1} · not locked`,
    locked: `Locked · v${rubric?.version ?? 1}`,
    failed: "Drafting failed",
  };

  return [
    {
      key: "paper",
      label: "Question paper",
      detail: exam.questionPaperKey ? "Uploaded" : "Not uploaded",
      done: Boolean(exam.questionPaperKey),
    },
    {
      key: "rubric",
      label: "Rubric",
      detail: rubric ? rubricDetail[rubric.status] : "Not started",
      done: rubric?.status === "locked",
    },
    {
      key: "copies",
      label: "Copies",
      detail: copies.length === 0 ? "None yet" : inPipeline > 0 ? `${plural(copies.length, "copy", "copies")} · ${inPipeline} being read` : `${plural(copies.length, "copy", "copies")} marked`,
      done: copies.length > 0 && inPipeline === 0 && marked === copies.length,
    },
    {
      key: "review",
      label: "Review",
      detail: copies.length === 0 ? "Nothing yet" : flagged > 0 ? `${plural(flagged, "mark")} flagged` : "All clear",
      done: copies.length > 0 && flagged === 0,
    },
    {
      key: "results",
      label: "Results",
      detail: exam.resultsReleased ? "Released" : "Not released",
      done: exam.resultsReleased,
    },
  ];
}

/** The first stage that isn't done: what the instructor should do next. */
export function nextStage(stages: Stage[]): Stage | undefined {
  return stages.find((s) => !s.done);
}

/** What to do next, in words. Copies already in but still being read means waiting, not uploading. */
export function nextActionLabel(stage: Stage, copies: CopySummary[]): string {
  if (stage.key === "copies" && copies.length > 0) {
    const inPipeline = copies.filter((c) => ["uploaded", "reading", "marking"].includes(c.copy.status)).length;
    const failed = copies.filter((c) => c.copy.status === "failed").length;
    if (inPipeline > 0) return `Wait for ${plural(inPipeline, "copy", "copies")} to be read and marked`;
    if (failed > 0) return `Re-mark ${plural(failed, "failed copy", "failed copies")}`;
  }
  return NEXT_ACTION[stage.key];
}

export const NEXT_ACTION: Record<StageKey, string> = {
  paper: "Upload the question paper",
  rubric: "Draft and lock the rubric",
  copies: "Upload the class's copies",
  review: "Review the flagged marks",
  results: "Release results to the class",
};

export const TERM_LABEL = { semester_1: "Semester 1", semester_2: "Semester 2", summer: "Summer term" } as const;
/** The big figure in a course's margin: 1, 2 or S. */
export const TERM_FIGURE = { semester_1: "1", semester_2: "2", summer: "S" } as const;
export const EXAM_KIND_LABEL = {
  quiz: "Quiz",
  midsem: "Mid-semester",
  endsem: "End-semester",
  assignment: "Assignment",
  other: "Exam",
} as const;

/** "2026-27" → "2026–27" */
export const yearLabel = (academicYear: string) => academicYear.replace("-", "–");
