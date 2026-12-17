import type { CopySummary } from "@/lib/data";

type Status = CopySummary["copy"]["status"];

/**
 * How each copy status reads on screen. Colour follows "who has it now":
 * ink while the AI is reading or marking, red pen when it needs the instructor,
 * plain foreground once code has settled the marks.
 */
export const COPY_STATUS: Record<Status, { label: string; hint: string; tone: string; group: CopyGroup }> = {
  uploaded: { label: "Queued", hint: "Uploaded. Waiting to be read.", tone: "text-foreground/60 border-foreground/25", group: "working" },
  reading: { label: "AI reading", hint: "The handwriting is being read.", tone: "text-ink border-ink/40", group: "working" },
  marking: { label: "AI marking", hint: "Steps are being marked against your rubric.", tone: "text-ink border-ink/40", group: "working" },
  needs_review: { label: "Needs you", hint: "Code flagged marks for you to check.", tone: "text-redpen border-redpen/50", group: "review" },
  marked: { label: "Marked", hint: "Every mark checked. Totals added by code.", tone: "text-foreground border-foreground/40", group: "marked" },
  failed: { label: "Failed", hint: "Something went wrong. You can re-mark it.", tone: "text-redpen border-redpen/50 border-dashed", group: "failed" },
};

export type CopyGroup = "review" | "working" | "marked" | "failed";

export const COPY_GROUPS: { key: CopyGroup | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "review", label: "Needs you" },
  { key: "working", label: "In progress" },
  { key: "marked", label: "Marked" },
  { key: "failed", label: "Failed" },
];

/** How many copies are in each group. Counts of records only; no marks are added up here. */
export function groupCounts(copies: CopySummary[]): Record<CopyGroup | "all", number> {
  const counts = { all: copies.length, review: 0, working: 0, marked: 0, failed: 0 };
  for (const c of copies) counts[COPY_STATUS[c.copy.status].group] += 1;
  return counts;
}

/** 4.5 stays 4.5, 5 stays 5. Display only. */
export const marksLabel = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ""));
