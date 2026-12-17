/**
 * One real Bedrock call through the gateway, on the synthetic demo (question 2).
 * Proves model access, credentials and structured output work. Costs a fraction of a cent.
 *
 *   npm run model:smoke -w api                        # default model
 *   npm run model:smoke -w api -- apac.amazon.nova-pro-v1:0
 *
 * Uses your AWS login (run `aws login` first). No student data: fixtures only.
 */
import { z } from "zod";
import { Answer, ModelMarking, Rubric } from "@touchstone/shared";
import { loadFixture } from "../src/fixtures";
import { assertCoversSteps } from "../src/marking/mark-question";
import { DEFAULT_MODEL_ID, createGateway } from "../src/model";

const modelId = process.argv[2] ?? DEFAULT_MODEL_ID;
const rubric = loadFixture("demo", "rubric.json", Rubric);
const answers = loadFixture("demo", "answers.json", z.array(Answer));
const question = rubric.questions.find((q) => q.id === "q2")!;
const answer = answers.find((a) => a.questionId === "q2")!;

const gateway = createGateway({ ...process.env, MODEL_MODE: "bedrock", MODEL_ID: modelId }, () => () => undefined);
const started = Date.now();
const reply = await gateway.run({
  task: "mark",
  promptVersion: "smoke-1",
  system:
    "You mark one answer from a college exam against a rubric. For each step, give a verdict, marks in half-mark steps, " +
    "and evidence: an exact quote copied from the answer, or none. Never add up a total.",
  content: [
    {
      type: "text",
      text: JSON.stringify({ question: { number: question.number, text: question.text, steps: question.steps }, answer: answer.text }),
    },
  ],
  schema: ModelMarking,
  validate: (m) => assertCoversSteps(question, m),
  fixtureKey: "smoke",
  maxTokens: 1500,
});

console.log(`model     ${reply.generatedBy.modelId}`);
console.log(`attempts  ${reply.attempts}   tokens in/out ${reply.usage?.inputTokens}/${reply.usage?.outputTokens}   ${Date.now() - started} ms`);
for (const p of reply.data.proposals) {
  const ev = p.evidence.type === "quote" ? `"${p.evidence.text}"` : p.evidence.type;
  console.log(`  ${p.stepId}  ${p.verdict.padEnd(7)} ${String(p.marks).padStart(3)}  ${p.confidence.padEnd(6)} ${ev}  ${p.reason}`);
}
