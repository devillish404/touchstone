import { z } from "zod";
import { Box, Confidence, Marks, PageIndex } from "./common";
import { QuestionKind, StepKind } from "./rubric";

/**
 * What the AI must return. Every Bedrock reply is parsed with one of these
 * schemas in the model gateway; a reply that fails is retried or rejected,
 * never used unchecked.
 *
 * These are SUGGESTIONS. Code decides what they turn into (see marks.ts).
 * Fields the model might leave empty are nullable, not optional, so the model
 * is always asked to answer every field.
 */

// ---------- Marking one step ----------

export const Verdict = z.enum(["full", "partial", "none"]);
export type Verdict = z.infer<typeof Verdict>;

export const Mistake = z.enum(["omitted", "wrong_concept", "calculation_slip", "incomplete", "missing_unit"]);
export type Mistake = z.infer<typeof Mistake>;

/** Evidence for a mark: exact words from the answer, or a region of the page (for diagrams). */
export const Evidence = z.discriminatedUnion("type", [
  z.object({ type: z.literal("quote"), text: z.string().min(1).max(2000) }),
  z.object({ type: z.literal("region"), page: PageIndex, box: Box }),
  z.object({ type: z.literal("none") }),
]);
export type Evidence = z.infer<typeof Evidence>;

export const ModelProposal = z.object({
  stepId: z.string().min(1),
  verdict: Verdict,
  marks: Marks,
  evidence: Evidence,
  confidence: Confidence,
  mistake: Mistake.nullable(),
  reason: z.string().min(1).max(500), // one short sentence
});
export type ModelProposal = z.infer<typeof ModelProposal>;

/** One call marks one question: a proposal for each of its steps. There is no total, on purpose. */
export const ModelMarking = z.object({
  proposals: z.array(ModelProposal).min(1).max(50),
});
export type ModelMarking = z.infer<typeof ModelMarking>;

// ---------- Drafting a rubric from the question paper ----------

export const ModelRubricStep = z.object({
  kind: StepKind,
  description: z.string().min(1).max(1000),
  marks: Marks.positive(),
  acceptable: z.array(z.string().min(1).max(1000)).max(20),
  partialAllowed: z.boolean(),
  /** "scheme" if taken from the marking scheme, "ai_suggested" if the model added it. */
  source: z.enum(["scheme", "ai_suggested"]),
});
export type ModelRubricStep = z.infer<typeof ModelRubricStep>;

export const ModelRubricDraft = z.object({
  questions: z
    .array(
      z.object({
        number: z.string().min(1).max(20),
        section: z.string().max(20).nullable(),
        kind: QuestionKind,
        text: z.string().min(1).max(5000),
        topic: z.string().min(1).max(200),
        maxMarks: Marks.positive(),
        choiceGroup: z.string().min(1).max(20).nullable(),
        steps: z.array(ModelRubricStep).min(1).max(50),
      }),
    )
    .min(1)
    .max(100),
});
export type ModelRubricDraft = z.infer<typeof ModelRubricDraft>;

// ---------- Reading handwriting, one page per call ----------

/** One written line. Code splits it into words and works out where each word sits. */
export const ModelLine = z.object({
  /** Exactly what is written, mistakes included. Unreadable parts are written as [illegible]. */
  text: z.string().max(2000),
  /** Roughly how far down the page it is (0 to 100), read off the ruler code prints beside the page. Code finds the exact place from the ink. */
  middle: z.number(),
  /** Words of `text` the model isn't sure it read correctly. */
  unclear: z.array(z.string().max(200)).max(200),
});
export type ModelLine = z.infer<typeof ModelLine>;

export const ModelTranscription = z.object({
  /** Lines in reading order. Empty for a blank page. */
  lines: z.array(ModelLine).max(300),
});
export type ModelTranscription = z.infer<typeof ModelTranscription>;

// ---------- Splitting the transcript into answers ----------

export const ModelSplit = z.object({
  answers: z.array(
    z.object({
      questionNumber: z.string().min(1).max(20), // as printed in the rubric
      attempted: z.boolean(),
      /** Exact text of the answer, copied from the transcript. Code maps it back to word ids. */
      text: z.string().max(20000),
    }),
  ),
});
export type ModelSplit = z.infer<typeof ModelSplit>;

// ---------- Feedback for the student ----------

export const ModelFeedback = z.object({
  feedback: z.string().min(1).max(1000), // where marks were lost and what to do, in plain words
});
export type ModelFeedback = z.infer<typeof ModelFeedback>;
