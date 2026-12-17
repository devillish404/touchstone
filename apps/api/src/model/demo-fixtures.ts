import { z } from "zod";
import { Answer, Result, Rubric, type ModelMarking, type ModelRubricDraft, type ModelSplit } from "@touchstone/shared";
import { loadFixture } from "../fixtures";
import type { FixtureLookup } from "./fixture";

/**
 * Recorded model replies for a fixture set (default "demo"), rebuilt from its files:
 * - mark  "<copyId>/<questionId>": the proposals stored in result.json
 * - split "<copyId>": the answers in answers.json, by question number
 * - feedback "<copyId>/<questionId>": the feedback stored in result.json
 * - draft_rubric (any exam): the demo rubric, as the model would have drafted it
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

  const draft: ModelRubricDraft = {
    questions: rubric.questions.map((q) => ({
      number: q.number,
      section: q.section ?? null,
      kind: q.kind,
      text: q.text,
      topic: q.topic,
      maxMarks: q.maxMarks,
      choiceGroup: q.choiceGroup ?? null,
      steps: q.steps.map(({ id: _id, source, ...step }) => ({ ...step, source: source === "scheme" ? "scheme" : "ai_suggested" })),
    })),
  };

  // A rubric drafted in fixture mode numbers its questions by position ("q1", "q2", "q3", "q4",
  // steps "q3-s1"), not with the demo's own ids ("q3a", steps "q3a-s1"). Map position to the demo
  // question, and rename the step ids in the recorded reply to the drafted ones.
  const demoIdByDraftedId = new Map(rubric.questions.map((q, i) => [`q${i + 1}`, q.id]));
  const renameSteps = (reply: unknown, from: string, to: string): unknown => {
    if (from === to || !reply || typeof reply !== "object" || !("proposals" in reply)) return reply;
    const marking = reply as ModelMarking;
    return { ...marking, proposals: marking.proposals.map((p) => ({ ...p, stepId: p.stepId.replace(`${from}-`, `${to}-`) })) };
  };

  // Any copy replays the demo recording: "<anyCopyId>/q2" falls back to "<demoCopyId>/q2".
  return (task, key) => {
    if (task === "draft_rubric") return draft;
    const exact = replies.get(`${task}:${key}`);
    if (exact !== undefined) return exact;
    const [, questionId, ...rest] = key.split("/");
    if (questionId === undefined) return replies.get(`${task}:${result.copyId}`);
    const byId = replies.get(`${task}:${[result.copyId, questionId, ...rest].join("/")}`);
    if (byId !== undefined) return byId;
    const demoId = demoIdByDraftedId.get(questionId);
    if (!demoId) return undefined;
    return renameSteps(replies.get(`${task}:${[result.copyId, demoId, ...rest].join("/")}`), demoId, questionId);
  };
}
