import { z } from "zod";
import { Id, Marks, Timestamp } from "./common";
import { Mistake } from "./model";

/** All of this is computed by code from Results. */

const Fraction = z.number().min(0).max(1);

// ---------- Class view ----------

export const HeatmapCell = z.object({
  questionId: Id,
  stepId: Id,
  topic: z.string(),
  copies: z.int().min(0), // copies where this question counted
  lost: Fraction, // share of available marks the class lost on this step
});
export type HeatmapCell = z.infer<typeof HeatmapCell>;

export const Heatmap = z.object({
  examId: Id,
  rubricVersion: z.int().min(1),
  copies: z.int().min(0),
  mean: z.number().nonnegative().optional(),
  cells: z.array(HeatmapCell),
  weakTopics: z.array(z.object({ topic: z.string(), lostMarks: Marks, maxMarks: Marks })), // most lost first
  mistakes: z.array(z.object({ mistake: Mistake, steps: z.int().min(0), lostMarks: Marks })), // why marks were lost
  computedAt: Timestamp,
});
export type Heatmap = z.infer<typeof Heatmap>;

// ---------- Honest measurement against real teacher marks ----------

/** The marks a teacher gave on paper, typed in per question. Used only to measure agreement. */
export const TeacherMarks = z.object({
  copyId: Id,
  examId: Id,
  marks: z.array(z.object({ questionId: Id, marks: Marks })),
  /** Decided before marking, so the test set is never used to tune prompts. */
  split: z.enum(["tune", "test"]),
  enteredBy: Id,
  enteredAt: Timestamp,
});
export type TeacherMarks = z.infer<typeof TeacherMarks>;

export const AgreementStats = z.object({
  pairs: z.int().min(0), // question marks compared
  exact: Fraction, // same mark
  withinOne: Fraction, // differ by 1 mark or less
  meanAbsDiff: z.number().min(0),
});
export type AgreementStats = z.infer<typeof AgreementStats>;

/**
 * Touchstone vs the teacher. "tune" copies may be used to improve prompts;
 * the number we report comes from "test" copies only.
 */
export const AgreementReport = z.object({
  examId: Id,
  rubricVersion: z.int().min(1),
  split: z.enum(["tune", "test", "all"]),
  copies: z.int().min(0),
  overall: AgreementStats,
  perQuestion: z.array(AgreementStats.extend({ questionId: Id })),
  computedAt: Timestamp,
});
export type AgreementReport = z.infer<typeof AgreementReport>;
