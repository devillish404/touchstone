/**
 * Builds fixtures/demo/heatmap.json and agreement.json for the demo class (Quiz 1).
 *
 * The heatmap and agreement numbers come from the real analytics code
 * (computeHeatmap, computeAgreement), run over synthetic results whose totals
 * match the class list in more-copies.json, plus Copy 07's recorded result.
 * Every student, mark and instructor mark here is made up.
 *
 *   npx tsx scripts/demo-class-analytics.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { AgreementReport, Heatmap, Result, Rubric, SCHEMA_VERSION, type Mistake, type TeacherMarks } from "@touchstone/shared";

import { computeAgreement, computeHeatmap } from "../src/marking/analytics";

const dir = join(import.meta.dirname, "../../../fixtures/demo");
const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8")).data;
const write = (name: string, note: string, data: unknown) =>
  writeFileSync(join(dir, name), JSON.stringify({ schemaVersion: SCHEMA_VERSION, note, data }, null, 2) + "\n");

const rubric = Rubric.parse(read("rubric.json"));
const copy07 = Result.parse(read("result.json"));
const at = "2026-12-18T09:30:00Z";

/** Step marks per copy. q3a and q3b are an OR choice: each copy answers one. */
type Plan = { q1: number; q2: [number, number, number]; or: "q3a" | "q3b"; q3: [number, number]; lost?: Record<string, Mistake> };
const plans: Record<string, Plan> = {
  "copy-01": { q1: 1, q2: [1, 1, 1], or: "q3b", q3: [1, 1] },
  "copy-02": { q1: 1, q2: [1, 1, 0.5], or: "q3a", q3: [0, 1], lost: { "q2-s3": "missing_unit", "q3a-s1": "wrong_concept" } },
  "copy-03": { q1: 0, q2: [1, 1, 0], or: "q3b", q3: [1, 0], lost: { "q1-s1": "wrong_concept", "q2-s3": "calculation_slip", "q3b-s2": "omitted" } },
  "copy-04": { q1: 1, q2: [1, 1, 1], or: "q3a", q3: [0.5, 1], lost: { "q3a-s1": "incomplete" } },
  "copy-09": { q1: 0, q2: [1, 0, 0], or: "q3b", q3: [1, 0], lost: { "q1-s1": "wrong_concept", "q2-s2": "calculation_slip", "q2-s3": "omitted", "q3b-s2": "omitted" } },
  "copy-11": { q1: 1, q2: [1, 1, 0], or: "q3a", q3: [0, 1], lost: { "q2-s3": "missing_unit", "q3a-s1": "incomplete" } },
  "copy-12": { q1: 1, q2: [1, 1, 1], or: "q3a", q3: [1, 1] },
};

function build(copyId: string, plan: Plan): Result {
  const marksFor: Record<string, number> = {
    "q1-s1": plan.q1,
    "q2-s1": plan.q2[0],
    "q2-s2": plan.q2[1],
    "q2-s3": plan.q2[2],
    [`${plan.or}-s1`]: plan.q3[0],
    [`${plan.or}-s2`]: plan.q3[1],
  };
  const questions = rubric.questions.map((q) => {
    const attempted = q.id === "q1" || q.id === "q2" || q.id === plan.or;
    const steps = attempted
      ? q.steps.map((s) => {
          const marks = marksFor[s.id] ?? 0;
          const verdict = marks === s.marks ? "full" : marks === 0 ? "none" : "partial";
          return {
            stepId: s.id,
            proposal: {
              stepId: s.id,
              verdict,
              marks,
              evidence: marks > 0 ? { type: "quote" as const, text: "(synthetic)" } : { type: "none" as const },
              confidence: "high" as const,
              mistake: marks < s.marks ? (plan.lost?.[s.id] ?? "incomplete") : null,
              reason: "Synthetic demo mark.",
            },
            generatedBy: { modelId: "fixture", promptVersion: "mark-v1", at },
            check: { found: marks > 0, wordIds: [] },
            marks,
            flags: [],
          };
        })
      : [];
    const qMarks = steps.reduce((n, s) => n + s.marks, 0);
    return { questionId: q.id, attempted, counted: attempted, steps, marks: qMarks, maxMarks: q.maxMarks, needsReview: false };
  });
  const total = questions.filter((q) => q.counted).reduce((n, q) => n + q.marks, 0);
  return Result.parse({ copyId, examId: rubric.examId, rubricId: rubric.id, rubricVersion: rubric.version, questions, total, maxTotal: 6, flaggedCount: 0, computedAt: at });
}

const results = [copy07, ...Object.entries(plans).map(([id, p]) => build(id, p))];

// The instructor's own paper marks for six copies, typed in per question. Four are the "test" split.
const teacher = (copyId: string, split: "tune" | "test", marks: Record<string, number>): TeacherMarks => ({
  copyId,
  examId: rubric.examId,
  marks: Object.entries(marks).map(([questionId, m]) => ({ questionId, marks: m })),
  split,
  enteredBy: "teacher-mock-1",
  enteredAt: at,
});
const teacherMarks = [
  teacher("copy-01", "test", { q1: 1, q2: 3, q3b: 2 }),
  teacher("copy-02", "test", { q1: 1, q2: 3, q3a: 1 }),
  teacher("copy-07", "test", { q1: 1, q2: 2.5, q3a: 2 }),
  teacher("copy-12", "test", { q1: 1, q2: 3, q3a: 2 }),
  teacher("copy-03", "tune", { q1: 0, q2: 2, q3b: 1 }),
  teacher("copy-09", "tune", { q1: 0, q2: 1, q3b: 1.5 }),
];

const heatmap = Heatmap.parse(computeHeatmap(rubric, results, at));
const agreement = AgreementReport.parse(computeAgreement(rubric, results, teacherMarks, at));

write("heatmap.json", "Synthetic: computed by computeHeatmap over 8 made-up results (scripts/demo-class-analytics.ts).", heatmap);
write("agreement.json", "Synthetic: computed by computeAgreement from made-up instructor marks (scripts/demo-class-analytics.ts).", agreement);
console.log(`heatmap: ${heatmap.copies} copies, ${heatmap.cells.length} cells; agreement: ${agreement.copies} copies, exact ${agreement.overall.exact}`);
