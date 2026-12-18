import { test } from "node:test";
import assert from "node:assert/strict";
import type { Step } from "@touchstone/shared";
import { assessStep } from "./entailment";

const step: Step = {
  id: "s1",
  description: "Current doubles when voltage doubles.",
  marks: 2,
  kind: "concept",
  partialAllowed: false,
  acceptable: [],
  source: "teacher",
};
const confident = async () => ({ support: 0.99, contradiction: 0.002 });
test("supporting text is quoted and provisional even at high model confidence", async () => {
  const a = await assessStep(step, "The current doubles when voltage doubles.", confident);
  assert.equal(a.marks, 2);
  assert.equal(a.confidence, "medium");
  assert.deepEqual(a.evidence, { type: "quote", text: "The current doubles when voltage doubles." });
});
test("reject opposing quantities, negations and changed numbers despite high support", async () => {
  for (const answer of ["The current halves.", "The current does not double.", "The current stays the same.", "The current triples."]) {
    assert.equal((await assessStep(step, answer, confident)).marks, 0);
  }
  assert.equal((await assessStep({ ...step, description: "The speed is 30 m/s." }, "The speed is 130 m/s.", confident)).marks, 0);
});
test("uncertain, long and unsupported work needs human review", async () => {
  for (const answer of ["a".repeat(1801), "", "पानी"]) {
    assert.equal((await assessStep(step, answer, confident)).confidence, "low");
  }
  assert.equal((await assessStep({ ...step, kind: "diagram" }, "A triangle", confident)).marks, 0);
  assert.equal((await assessStep(step, "The circuit is closed.", async () => ({ support: 0.56, contradiction: 0.03 }))).confidence, "low");
});
