import {
  finalStepMarks,
  type AgreementReport,
  type AgreementStats,
  type Heatmap,
  type Mistake,
  type Result,
  type Rubric,
  type TeacherMarks,
} from "@touchstone/shared";

/** Class views, computed by code from results. Only results marked against `rubric` are counted. */

const round = (n: number, places = 4) => Math.round(n * 10 ** places) / 10 ** places;
const half = (n: number) => Math.round(n * 2) / 2; // marks are half-mark steps; sums of them are too

export function computeHeatmap(rubric: Rubric, results: readonly Result[], computedAt: string): Heatmap {
  const mine = results.filter((r) => r.rubricId === rubric.id && r.rubricVersion === rubric.version);
  const cells: Heatmap["cells"] = [];
  const topics = new Map<string, { lostMarks: number; maxMarks: number }>();
  const mistakes = new Map<Mistake, { steps: number; lostMarks: number }>();

  for (const q of rubric.questions) {
    const counted = mine.flatMap((r) => r.questions.filter((x) => x.questionId === q.id && x.counted));
    for (const step of q.steps) {
      let got = 0;
      for (const qr of counted) {
        const sm = qr.steps.find((s) => s.stepId === step.id); // missing = not attempted = 0
        const marks = sm ? finalStepMarks(sm) : 0;
        got += marks;
        const lost = step.marks - marks;
        const mistake = sm ? sm.proposal.mistake : "omitted";
        if (lost > 0 && mistake) {
          const m = mistakes.get(mistake) ?? { steps: 0, lostMarks: 0 };
          mistakes.set(mistake, { steps: m.steps + 1, lostMarks: m.lostMarks + lost });
        }
      }
      const available = counted.length * step.marks;
      cells.push({ questionId: q.id, stepId: step.id, topic: q.topic, copies: counted.length, lost: available === 0 ? 0 : round(1 - got / available) });
      const t = topics.get(q.topic) ?? { lostMarks: 0, maxMarks: 0 };
      topics.set(q.topic, { lostMarks: t.lostMarks + (available - got), maxMarks: t.maxMarks + available });
    }
  }

  return {
    examId: rubric.examId,
    rubricVersion: rubric.version,
    copies: mine.length,
    ...(mine.length ? {mean:round(mine.reduce((sum,r)=>sum+r.total,0)/mine.length,2)} : {}),
    cells,
    weakTopics: [...topics]
      .map(([topic, t]) => ({ topic, lostMarks: half(t.lostMarks), maxMarks: half(t.maxMarks) }))
      .filter((t) => t.maxMarks > 0)
      .sort((a, b) => b.lostMarks / b.maxMarks - a.lostMarks / a.maxMarks || b.lostMarks - a.lostMarks),
    mistakes: [...mistakes]
      .map(([mistake, m]) => ({ mistake, steps: m.steps, lostMarks: half(m.lostMarks) }))
      .sort((a, b) => b.lostMarks - a.lostMarks),
    computedAt,
  };
}

function stats(pairs: ReadonlyArray<readonly [number, number]>): AgreementStats {
  if (pairs.length === 0) return { pairs: 0, exact: 0, withinOne: 0, meanAbsDiff: 0 };
  const diffs = pairs.map(([a, b]) => Math.abs(a - b));
  return {
    pairs: pairs.length,
    exact: round(diffs.filter((d) => d === 0).length / pairs.length),
    withinOne: round(diffs.filter((d) => d <= 1).length / pairs.length),
    meanAbsDiff: round(diffs.reduce((s, d) => s + d, 0) / pairs.length),
  };
}

/**
 * Touchstone's question marks against the instructor's paper marks.
 * The reported number uses "test" copies only (decided before marking); "all" if there are none yet.
 */
export function computeAgreement(
  rubric: Rubric,
  results: readonly Result[],
  teacherMarks: readonly TeacherMarks[],
  computedAt: string,
): AgreementReport {
  const resultOf = new Map(results.filter((r) => r.rubricId === rubric.id && r.rubricVersion === rubric.version).map((r) => [r.copyId, r]));
  const paired = teacherMarks.filter((t) => resultOf.has(t.copyId));
  const hasTest = paired.some((t) => t.split === "test");
  const used = hasTest ? paired.filter((t) => t.split === "test") : paired;

  const byQuestion = new Map<string, Array<readonly [number, number]>>();
  for (const t of used) {
    const r = resultOf.get(t.copyId)!;
    for (const m of t.marks) {
      const qr = r.questions.find((q) => q.questionId === m.questionId && q.counted);
      if (!qr) continue;
      byQuestion.set(m.questionId, [...(byQuestion.get(m.questionId) ?? []), [qr.marks, m.marks] as const]);
    }
  }

  return {
    examId: rubric.examId,
    rubricVersion: rubric.version,
    split: hasTest ? "test" : "all",
    copies: used.length,
    overall: stats([...byQuestion.values()].flat()),
    perQuestion: rubric.questions.filter((q) => byQuestion.has(q.id)).map((q) => ({ questionId: q.id, ...stats(byQuestion.get(q.id)!) })),
    computedAt,
  };
}
