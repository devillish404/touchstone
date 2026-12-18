/**
 * One real Bedrock call through the gateway, on one made-up question.
 * Proves model access, credentials and structured output work. Costs a fraction of a cent.
 *
 *   npm run model:smoke -w api                        # default model
 *   npm run model:smoke -w api -- apac.amazon.nova-pro-v1:0
 *
 * Uses your AWS login (run `aws login` first). No student data.
 */
import { ModelMarking, type Question } from "@touchstone/shared";
import { assertCoversSteps } from "../src/marking/mark-question";
import { DEFAULT_MODEL_ID, createGateway } from "../src/model";

const modelId = process.argv[2] ?? DEFAULT_MODEL_ID;
const step = (id: string, kind: "formula" | "answer", description: string) => ({ id, kind, description, marks: 1, acceptable: [], partialAllowed: true, source: "teacher" as const });
const question: Question = {
  id: "q1",
  number: "1",
  kind: "numerical",
  text: "12 V drives 3 A through a resistor. Find its resistance.",
  topic: "Ohm's law",
  maxMarks: 2,
  steps: [step("q1-s1", "formula", "Writes V = IR"), step("q1-s2", "answer", "R = 4 ohm, with the unit")],
};
const answer = "V = IR, R = 12/3, R = 4";

const gateway = createGateway({ ...process.env, MODEL_MODE: "bedrock", MODEL_ID: modelId });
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
      text: JSON.stringify({ question: { number: question.number, text: question.text, steps: question.steps }, answer }),
    },
  ],
  schema: ModelMarking,
  validate: (m) => assertCoversSteps(question, m),
  maxTokens: 1500,
});

console.log(`model     ${reply.generatedBy.modelId}`);
console.log(`attempts  ${reply.attempts}   tokens in/out ${reply.usage?.inputTokens}/${reply.usage?.outputTokens}   ${Date.now() - started} ms`);
for (const p of reply.data.proposals) {
  const ev = p.evidence.type === "quote" ? `"${p.evidence.text}"` : p.evidence.type;
  console.log(`  ${p.stepId}  ${p.verdict.padEnd(7)} ${String(p.marks).padStart(3)}  ${p.confidence.padEnd(6)} ${ev}  ${p.reason}`);
}
