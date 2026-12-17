import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Heatmap, AgreementReport, Result, Rubric } from "@touchstone/shared";
import { loadFixture } from "../fixtures";
import { computeAgreement, computeHeatmap } from "./analytics";

const rubric = loadFixture("demo", "rubric.json", Rubric);
const result = loadFixture("demo", "result.json", Result);
const AT = "2026-12-18T12:00:00Z";

describe("heatmap", () => {
  const h = Heatmap.parse(computeHeatmap(rubric, [result], AT));

  test("lost share per step, from counted questions only", () => {
    const cell = (stepId: string) => h.cells.find((c) => c.stepId === stepId)!;
    assert.equal(cell("q2-s3").lost, 0.5); // 0.5 of 1
    assert.equal(cell("q2-s1").lost, 0);
    assert.equal(cell("q3a-s1").lost, 0.5);
    assert.equal(cell("q3b-s1").copies, 0); // the OR side that didn't count
  });

  test("weak topics come first, and every lost mark is accounted for", () => {
    const lost = h.weakTopics.reduce((s, t) => s + t.lostMarks, 0);
    assert.equal(lost, result.maxTotal - result.total);
    assert.ok(h.weakTopics[0]!.lostMarks / h.weakTopics[0]!.maxMarks >= h.weakTopics.at(-1)!.lostMarks / h.weakTopics.at(-1)!.maxMarks);
  });

  test("results from another rubric version are ignored", () => {
    assert.equal(computeHeatmap({ ...rubric, version: 2 }, [result], AT).copies, 0);
  });
});

describe("agreement", () => {
  const teacher = (copyId: string, split: "tune" | "test", marks: Record<string, number>) => ({
    copyId,
    examId: result.examId,
    marks: Object.entries(marks).map(([questionId, m]) => ({ questionId, marks: m })),
    split,
    enteredBy: "t1",
    enteredAt: AT,
  });

  test("the reported number uses test copies only", () => {
    const r2 = { ...result, copyId: "copy-08" };
    const report = AgreementReport.parse(
      computeAgreement(rubric, [result, r2], [teacher("copy-07", "test", { q1: 1, q2: 3, q3a: 1.5 }), teacher("copy-08", "tune", { q1: 0, q2: 0, q3a: 0 })], AT),
    );
    assert.equal(report.split, "test");
    assert.equal(report.copies, 1);
    assert.deepEqual(report.overall, { pairs: 3, exact: 0.6667, withinOne: 1, meanAbsDiff: 0.1667 });
  });

  test("with no test copies yet, it says so (split: all)", () => {
    const report = computeAgreement(rubric, [result], [teacher("copy-07", "tune", { q1: 1 })], AT);
    assert.equal(report.split, "all");
    assert.equal(report.overall.exact, 1);
  });
});
