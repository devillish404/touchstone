import { z } from "zod";
import { Id, Marks, Timestamp } from "./common";
import { ModelProposal } from "./model";

/**
 * What code decides. Three layers per step, never mixed:
 *   proposal: what the AI suggested (kept as-is, for transparency)
 *   checks + marks + flags: what code decided from it
 *   review: what the teacher decided (wins over everything)
 * Every total in this file is computed by code, never by a model.
 */

/** Why a mark goes to the teacher. A step with no flags is trusted as is. */
export const Flag = z.enum([
  "uncertain", // the model's confidence is medium or low
  "hard_to_read", // a word in the evidence was read with low OCR confidence
  "no_evidence", // marks proposed with no evidence: code set them to 0
  "quote_not_found", // the quote isn't in the answer: code set the marks to 0
  "over_max", // more marks than the step is worth: code capped them
  "verdict_mismatch", // e.g. "none" with marks, or "full" with less than full marks
  "partial_not_allowed", // partial marks on a step that is all or nothing
  "region_evidence", // evidence is a page region (e.g. a diagram): a person must look
]);
export type Flag = z.infer<typeof Flag>;

/** Which model and prompt produced a proposal, so results can be reproduced and compared. */
export const GeneratedBy = z.object({
  modelId: z.string().min(1).max(200), // Bedrock model id, or the local rule/model that decided
  promptVersion: z.string().min(1).max(50),
  at: Timestamp,
});
export type GeneratedBy = z.infer<typeof GeneratedBy>;

/** What code found when it checked the evidence. */
export const EvidenceCheck = z.object({
  found: z.boolean(),
  wordIds: z.array(Id), // where the quote sits on the scan; empty if not found
  /** Lowest OCR confidence among those words. */
  minOcrConfidence: z.number().min(0).max(1).optional(),
});
export type EvidenceCheck = z.infer<typeof EvidenceCheck>;

const overrideNeedsMarks = (r: { action: "approve" | "override"; marks?: number | undefined }) =>
  r.action !== "override" || r.marks !== undefined;
const overrideNeedsMarksError = { message: "An override needs marks", path: ["marks"] };

const reviewFields = {
  action: z.enum(["approve", "override"]),
  marks: Marks.optional(), // required for override
  note: z.string().max(1000).optional(),
};

/** The teacher's decision on one step: what the review screen sends. */
export const ReviewDecision = z.object(reviewFields).refine(overrideNeedsMarks, overrideNeedsMarksError);
export type ReviewDecision = z.infer<typeof ReviewDecision>;

/** The decision as stored, with who made it and when. */
export const Review = z
  .object({
    ...reviewFields,
    by: Id, // the teacher
    at: Timestamp,
  })
  .refine(overrideNeedsMarks, overrideNeedsMarksError);
export type Review = z.infer<typeof Review>;

export const StepMark = z.object({
  stepId: Id,
  proposal: ModelProposal,
  generatedBy: GeneratedBy,
  check: EvidenceCheck,
  marks: Marks, // decided by code from the proposal and the checks
  flags: z.array(Flag),
  review: Review.optional(),
});
export type StepMark = z.infer<typeof StepMark>;

export const QuestionResult = z.object({
  questionId: Id,
  attempted: z.boolean(),
  /** False for the side of an "OR" choice that doesn't count (see the rubric's choiceRule). */
  counted: z.boolean(),
  steps: z.array(StepMark),
  marks: Marks, // sum of the final step marks
  maxMarks: Marks,
  needsReview: z.boolean(), // any flagged step without a teacher review
  feedback: z.string().max(1000).optional(), // AI-worded, shown to the student
});
export type QuestionResult = z.infer<typeof QuestionResult>;

/** The marked copy. Recomputed by code whenever a step mark or review changes. */
export const Result = z.object({
  copyId: Id,
  examId: Id,
  rubricId: Id,
  rubricVersion: z.int().min(1),
  questions: z.array(QuestionResult),
  total: Marks, // sum over counted questions
  maxTotal: Marks,
  flaggedCount: z.int().min(0), // steps still waiting for the teacher
  computedAt: Timestamp,
});
export type Result = z.infer<typeof Result>;
