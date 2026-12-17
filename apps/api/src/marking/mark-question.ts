import type { Answer, GeneratedBy, ModelMarking, Question, StepMark, Transcript, Word } from "@touchstone/shared";
import { checkStep } from "./check-step";

/** The model's marking doesn't cover the question's steps exactly. The gateway retries once on this. */
export class MarkingMismatchError extends Error {
  override name = "MarkingMismatchError";
}

/**
 * Rule 1 of the marking rules: one proposal per step and no unknown step ids.
 * Throws MarkingMismatchError otherwise (the caller retries the model once).
 */
export function assertCoversSteps(question: Question, marking: ModelMarking): void {
  const want = new Set(question.steps.map((s) => s.id));
  const seen = new Set<string>();
  for (const p of marking.proposals) {
    if (!want.has(p.stepId)) throw new MarkingMismatchError(`Unknown step id ${p.stepId} for question ${question.number}`);
    if (seen.has(p.stepId)) throw new MarkingMismatchError(`Step ${p.stepId} was marked twice`);
    seen.add(p.stepId);
  }
  const missing = [...want].filter((id) => !seen.has(id));
  if (missing.length > 0) throw new MarkingMismatchError(`No proposal for step(s) ${missing.join(", ")}`);
}

/** The answer's words, in the order the answer lists them. */
export function answerWords(answer: Answer, transcript: Transcript): Word[] {
  const byId = new Map(transcript.words.map((w) => [w.id, w]));
  return answer.wordIds.flatMap((id) => byId.get(id) ?? []);
}

/** Checks every proposal for one attempted question and returns the step marks code decided. */
export function markQuestion(input: {
  question: Question;
  answer: Answer;
  transcript: Transcript;
  marking: ModelMarking;
  generatedBy: GeneratedBy;
  /** Where quotes are searched. Defaults to the answer's own words. */
  words?: readonly Word[];
}): StepMark[] {
  const { question, marking, generatedBy } = input;
  assertCoversSteps(question, marking);
  const words = input.words ?? answerWords(input.answer, input.transcript);
  const proposalFor = new Map(marking.proposals.map((p) => [p.stepId, p]));
  return question.steps.map((step) =>
    checkStep({ step, proposal: proposalFor.get(step.id)!, generatedBy, answerWords: words }),
  );
}
