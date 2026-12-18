import { z } from "zod";
import { Id, Marks, Timestamp } from "./common";

/**
 * The rubric is the touchstone: every answer is tested against it.
 * AI drafts it, the teacher edits it, then LOCKS it. Only a locked rubric
 * can mark copies. Changing a locked rubric means making a new version;
 * every result records the version it was marked against.
 */

export const StepKind = z.enum([
  "formula",
  "substitution",
  "working",
  "answer",
  "unit",
  "diagram",
  "concept",
  "point", // a value point, e.g. in long theory answers
  "other",
]);
export type StepKind = z.infer<typeof StepKind>;

/** Where a step came from, so the teacher can see what the AI added. */
export const StepSource = z.enum(["scheme", "ai_suggested", "teacher"]);
export type StepSource = z.infer<typeof StepSource>;

/** One thing that earns marks. */
export const Step = z.object({
  id: Id, // unique within the rubric
  kind: StepKind,
  description: z.string().min(1).max(1000), // "Writes V = IR"
  marks: Marks.positive(),
  /** Other answers that also earn this step, e.g. another valid method. */
  acceptable: z.array(z.string().min(1).max(1000)).max(20),
  partialAllowed: z.boolean(),
  source: StepSource,
});
export type Step = z.infer<typeof Step>;

export const QuestionKind = z.enum(["mcq", "short", "long", "numerical", "case_based", "other"]);
export type QuestionKind = z.infer<typeof QuestionKind>;

export const Question = z
  .object({
    id: Id,
    number: z.string().min(1).max(20), // as printed: "12", "12(b)", "4.ii"
    section: z.string().max(20).optional(), // "Part A", "B"… if the paper has parts
    kind: QuestionKind,
    /** Explicit instructor key. No inferred synonyms or model-generated keys. */
    exactAnswers: z.array(z.string().trim().min(1).max(100)).min(1).max(20).optional(),
    text: z.string().min(1).max(5000),
    topic: z.string().min(1).max(200), // used for weak topics and the heatmap
    maxMarks: Marks.positive(),
    /** Questions with the same group are an internal "OR" choice: the student answers one. */
    choiceGroup: z.string().min(1).max(20).optional(),
    steps: z.array(Step).min(1).max(50),
  })
  .superRefine((q, ctx) => {
    if (q.exactAnswers && (q.steps.length !== 1 || q.steps[0]?.partialAllowed || !["mcq", "short", "numerical"].includes(q.kind))) {
      ctx.addIssue({ code: "custom", path: ["exactAnswers"], message: "Exact grading needs one all-or-nothing objective step" });
    }
    const sum = q.steps.reduce((acc, s) => acc + s.marks, 0);
    if (sum !== q.maxMarks) {
      ctx.addIssue({
        code: "custom",
        path: ["steps"],
        message: `Step marks add up to ${sum}, but the question is worth ${q.maxMarks}`,
      });
    }
  });
export type Question = z.infer<typeof Question>;

/** What happens when a student answers both sides of an "OR" choice. */
export const ChoiceRule = z.enum(["first_attempted", "best"]);
export type ChoiceRule = z.infer<typeof ChoiceRule>;

/**
 * drafting: the AI is writing the draft (it can take longer than one API call).
 * draft: the teacher can edit it.
 * locked: frozen; copies can be marked against it.
 * failed: drafting failed; the teacher can retry or write it by hand.
 */
export const RubricStatus = z.enum(["drafting", "draft", "locked", "failed"]);
export type RubricStatus = z.infer<typeof RubricStatus>;

export const Rubric = z
  .object({
    id: Id,
    examId: Id,
    version: z.int().min(1),
    status: RubricStatus,
    choiceRule: ChoiceRule,
    questions: z.array(Question).max(100),
    createdAt: Timestamp,
    lockedAt: Timestamp.optional(),
    failReason: z.string().max(500).optional(),
  })
  .superRefine((r, ctx) => {
    if (r.status === "locked") {
      if (!r.lockedAt) ctx.addIssue({ code: "custom", path: ["lockedAt"], message: "A locked rubric needs lockedAt" });
      if (r.questions.length === 0) {
        ctx.addIssue({ code: "custom", path: ["questions"], message: "A locked rubric needs at least one question" });
      }
    }

    const numbers = new Set<string>();
    const questionIds = new Set<string>();
    const stepIds = new Set<string>();
    r.questions.forEach((q, qi) => {
      if (numbers.has(q.number.trim()))
        ctx.addIssue({ code: "custom", path: ["questions", qi, "number"], message: "Duplicate question number" });
      numbers.add(q.number.trim());
      if (questionIds.has(q.id)) {
        ctx.addIssue({ code: "custom", path: ["questions", qi, "id"], message: `Duplicate question id ${q.id}` });
      }
      questionIds.add(q.id);
      q.steps.forEach((s, si) => {
        if (stepIds.has(s.id)) {
          ctx.addIssue({ code: "custom", path: ["questions", qi, "steps", si, "id"], message: `Duplicate step id ${s.id}` });
        }
        stepIds.add(s.id);
      });
    });

    // Every side of an "OR" choice must be worth the same, and a group needs at least two sides.
    const groups = new Map<string, number[]>();
    r.questions.forEach((q) => {
      if (q.choiceGroup) groups.set(q.choiceGroup, [...(groups.get(q.choiceGroup) ?? []), q.maxMarks]);
    });
    for (const [group, marks] of groups) {
      if (marks.length < 2) {
        ctx.addIssue({ code: "custom", path: ["questions"], message: `Choice group ${group} has only one question` });
      } else if (new Set(marks).size > 1) {
        ctx.addIssue({ code: "custom", path: ["questions"], message: `Questions in choice group ${group} are worth different marks` });
      }
    }
  });
export type Rubric = z.infer<typeof Rubric>;
