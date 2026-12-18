import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ModelMarking, type Question } from "@touchstone/shared";
import { EntailmentGateway } from "../src/model/entailment";
import { assertCoversSteps } from "../src/marking/mark-question";

const dir = process.env.MODEL_DIR;
if (!dir) throw new Error("Set MODEL_DIR to the directory containing the verified model and tokenizer.");
const gateway = new EntailmentGateway({ get: (key) => readFile(join(dir, ...key.split("/").slice(2))) });
const cases: [string, string, number][] = [
  ["Plants make glucose using light.", "Plants use sunlight to turn carbon dioxide and water into sugar.", 1],
  ["Oxygen is released.", "Plants use sunlight to turn carbon dioxide and water into sugar.", 0],
  ["Oxygen is released.", "Plants use sunlight to turn carbon dioxide and water into sugar, releasing oxygen.", 1],
  ["Plants produce oxygen.", "Plants do not produce oxygen.", 0],
  ["Plants produce oxygen.", "Water boils at 100 degrees.", 0],
  ["If the time doubles the velocity doubles.", "The velocity halves if the time doubles.", 0],
  [
    "Current doubles at fixed resistance when voltage doubles.",
    "If the resistance stays constant, doubling the voltage doubles the current.",
    1,
  ],
  ["Current doubles at fixed resistance when voltage doubles.", "The current remains the same when voltage doubles and resistance is fixed.", 0],
  [
    "Metals conduct electricity because electrons can move freely.",
    "In a metal, mobile electrons carry electrical charge through the material.",
    1,
  ],
  ["The water evaporates.", "Liquid water changes into water vapour.", 1],
  ["The pressure increases.", "The pressure falls.", 0],
  ["The resistance is 10 ohms.", "The resistance is 100 ohms.", 0],
];
let good = 0;
for (const [i, [description, answer, expected]] of cases.entries()) {
  const question: Question = {
    id: "q1",
    number: "1",
    topic: "Science",
    kind: "short",
    text: "Explain your answer.",
    maxMarks: 1,
    steps: [{ id: "step", source: "teacher", kind: "concept", partialAllowed: false, marks: 1, description, acceptable: [] }],
  };
  const words = answer.split(" ").map((text, k) => ({ text, id: "w" + k, page: 0, line: 0, confidence: 0.99 }));
  const result = await gateway.run({
    task: "mark",
    assessment: { question, words },
    system: "",
    content: [],
    schema: ModelMarking,
    promptVersion: "test",
    fixtureKey: "test",
    validate: (m) => assertCoversSteps(question, m),
  });
  if (result.generatedBy.modelId === "review") throw new Error("The model failed to run");
  const p = result.data.proposals[0]!;
  if (p.marks === expected) good++;
  else console.log("Mismatch", i + 1, description, expected, p.marks);
  if (p.marks > 0 && (p.evidence.type !== "quote" || !answer.includes(p.evidence.text))) throw new Error("Missing evidence");
}
console.log(good, "of", cases.length, "synthetic comparisons matched before review.");
