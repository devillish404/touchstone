import { z } from "zod";
import { Answer, Result, Rubric, type ModelMarking, type ModelSplit } from "@touchstone/shared";
import { loadFixture } from "../fixtures";
import type { FixtureLookup } from "./fixture";

/**
 * Recorded model replies for a fixture set (default "demo"), rebuilt from its files:
 * - mark  "<copyId>/<questionId>": the proposals stored in result.json
 * - split "<copyId>": the answers in answers.json, by question number
 * - feedback "<copyId>/<questionId>": the feedback stored in result.json
 * A key for any other copy id falls back to the recorded copy, so fixture mode works for every upload.
 */
export function fixtureLookup(set = "demo"): FixtureLookup {
  const rubric = loadFixture(set, "rubric.json", Rubric);
  const result = loadFixture(set, "result.json", Result);
  const answers = loadFixture(set, "answers.json", z.array(Answer));
  const numberOf = new Map(rubric.questions.map((q) => [q.id, q.number]));

  const replies = new Map<string, unknown>();
  for (const q of result.questions) {
    if (q.steps.length > 0) {
      const marking: ModelMarking = { proposals: q.steps.map((s) => s.proposal) };
      replies.set(`mark:${result.copyId}/${q.questionId}`, marking);
    }
    if (q.feedback) replies.set(`feedback:${result.copyId}/${q.questionId}`, { feedback: q.feedback });
  }
  const split: ModelSplit = {
    answers: answers.map((a) => ({ questionNumber: numberOf.get(a.questionId) ?? a.questionId, attempted: a.attempted, text: a.text })),
  };
  replies.set(`split:${result.copyId}`, split);

  // Any copy replays the demo recording: "<anyCopyId>/q2" falls back to "<demoCopyId>/q2".
  return (task, key) => {
    const exact = replies.get(`${task}:${key}`);
    if (exact !== undefined) return exact;
    const [, ...rest] = key.split("/");
    return replies.get(`${task}:${[result.copyId, ...rest].join("/")}`);
  };
}
