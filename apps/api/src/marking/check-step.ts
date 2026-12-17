import {
  MIN_OCR_CONFIDENCE,
  REVIEW_CONFIDENCE,
  type EvidenceCheck,
  type Flag,
  type GeneratedBy,
  type ModelProposal,
  type Step,
  type StepMark,
  type Word,
} from "@touchstone/shared";
import { findQuote } from "./find-quote";

/**
 * Turns one AI proposal into the mark code decides (docs/CONTRACT.md, "Marking rules").
 * The model suggests; this decides. Same input, same output, no model calls.
 */
export function checkStep(input: {
  step: Step;
  proposal: ModelProposal;
  generatedBy: GeneratedBy;
  /** The answer's words in reading order. */
  answerWords: readonly Word[];
}): StepMark {
  const { step, proposal, generatedBy, answerWords } = input;
  const flags: Flag[] = [];
  const proposed = proposal.marks;

  // 1. Evidence. No evidence, no mark.
  let check: EvidenceCheck = { found: false, wordIds: [] };
  let evidenceHolds = true;
  switch (proposal.evidence.type) {
    case "quote": {
      const { similarity: _similarity, ...found } = findQuote(proposal.evidence.text, answerWords);
      check = found;
      if (!found.found) {
        evidenceHolds = false;
        if (proposed > 0) flags.push("quote_not_found");
      }
      break;
    }
    case "none":
      if (proposed > 0) {
        evidenceHolds = false;
        flags.push("no_evidence");
      }
      break;
    case "region":
      flags.push("region_evidence"); // a diagram or similar: a person must look
      break;
  }

  // 2. Cap at what the step is worth.
  let marks = proposed;
  if (marks > step.marks) {
    marks = step.marks;
    flags.push("over_max");
  }

  // 3. The verdict must agree with the marks. Checked on the capped marks the model meant to give.
  const { verdict } = proposal;
  if (verdict === "none" && marks > 0) {
    marks = 0;
    flags.push("verdict_mismatch");
  } else if ((verdict === "full" && marks < step.marks) || (verdict === "partial" && (marks === 0 || marks === step.marks))) {
    flags.push("verdict_mismatch");
  }

  // 4. All-or-nothing steps.
  if (verdict === "partial" && !step.partialAllowed) flags.push("partial_not_allowed");

  // 5. Trust: the model's own doubt, and handwriting that was hard to read.
  if (REVIEW_CONFIDENCE.includes(proposal.confidence)) flags.push("uncertain");
  if (check.found && check.minOcrConfidence !== undefined && check.minOcrConfidence < MIN_OCR_CONFIDENCE) {
    flags.push("hard_to_read");
  }

  if (!evidenceHolds) marks = 0;

  return { stepId: step.id, proposal, generatedBy, check, marks, flags };
}
