import type { z } from "zod";
import { Copy, Course, Exam, Rubric, Transcript, type Answer, type ModelProposal, type Result, type Step } from "@touchstone/shared";
import { computeResult } from "../marking/compute-result";
import { markQuestion } from "../marking/mark-question";
import { checkReply, type ModelGateway, type ModelReply, type ModelRequest } from "../model/gateway";

/**
 * Inputs for unit tests only: one small exam and one answer to mark. Nothing in the
 * app or the Lambdas imports this. Results are worked out by the real marking code.
 */
const AT = "2026-12-18T09:00:00Z";
export const generatedBy = { modelId: "test", promptVersion: "mark-v1", at: AT };

export const course = Course.parse({ id: "c1", ownerId: "t1", code: "EEE101", title: "Circuits", term: "semester_1", academicYear: "2026-27", joinCode: "ABCDEF", createdAt: AT });
export const exam = Exam.parse({ id: "e1", courseId: "c1", ownerId: "t1", title: "Quiz 1", kind: "quiz", maxMarks: 6, resultsReleased: false, createdAt: AT });

const step = (id: string, kind: Step["kind"], description: string, partialAllowed = false): Step => ({ id, kind, description, marks: 1, acceptable: [], partialAllowed, source: "scheme" });

export const rubric: Rubric = Rubric.parse({
  id: "r1",
  examId: "e1",
  version: 1,
  status: "locked",
  choiceRule: "first_attempted",
  createdAt: AT,
  lockedAt: AT,
  questions: [
    { id: "q1", number: "1", kind: "mcq", text: "The unit of resistance?", topic: "Units", maxMarks: 1, steps: [step("q1-s1", "answer", "Chooses (c)")] },
    {
      id: "q2", number: "2", kind: "numerical", text: "12 V drives 3 A. Find R.", topic: "Ohm's law", maxMarks: 3,
      steps: [step("q2-s1", "formula", "Writes V = IR"), step("q2-s2", "substitution", "Substitutes 12 and 3"), step("q2-s3", "answer", "R = 4 ohm, with the unit", true)],
    },
    { id: "q3a", number: "3(a)", kind: "short", text: "State Joule's law.", topic: "Heating", maxMarks: 2, choiceGroup: "3", steps: [step("q3a-s1", "concept", "Heat depends on I², R and t", true), step("q3a-s2", "formula", "Writes H = I²Rt")] },
    { id: "q3b", number: "3(b)", kind: "short", text: "Why tungsten?", topic: "Heating", maxMarks: 2, choiceGroup: "3", steps: [step("q3b-s1", "point", "High melting point"), step("q3b-s2", "point", "High resistivity")] },
  ],
});

export const copy = Copy.parse({ id: "copy-1", examId: "e1", studentId: "s1", label: "Copy 01", status: "uploaded", pdfKey: "exams/e1/copies/copy-1.pdf", pages: [], uploadedBy: "s1", uploadedAt: AT, updatedAt: AT });

// Two pages of [line, words]. One word ("current") is hard to read.
const LINES: [page: number, text: string][] = [[0, "1. (c)"], [0, "2. V = IR"], [0, "R = V/I = 12/3"], [0, "R = 4"], [1, "3(a) Heat produced depends on current"], [1, "H = I²Rt"]];
const words = LINES.flatMap(([page, text], line) => text.split(" ").map((t) => ({ page, line, text: t, confidence: t === "current" ? 0.72 : 0.95 })));
export const transcript: Transcript = Transcript.parse({ copyId: copy.id, source: "textract", createdAt: AT, words: words.map((w, i) => ({ ...w, id: `p${w.page}-w${i}` })) });

const answer = (questionId: string, order: number, text: string, from: number, to: number): Answer => ({ copyId: copy.id, questionId, attempted: true, order, text, wordIds: transcript.words.slice(from, to).map((w) => w.id) });
export const answers: Answer[] = [
  answer("q1", 0, "(c)", 1, 2),
  answer("q2", 1, "V = IR\nR = V/I = 12/3\nR = 4", 3, 14),
  answer("q3a", 2, "Heat produced depends on current\nH = I²Rt", 15, 23),
  { copyId: copy.id, questionId: "q3b", attempted: false, text: "", wordIds: [] },
];

const full = (stepId: string, quote: string): ModelProposal => ({ stepId, verdict: "full", marks: 1, evidence: { type: "quote", text: quote }, confidence: "high", mistake: null, reason: "Correct." });
/** What a model might propose for each question. */
export const proposals: Record<string, ModelProposal[]> = {
  q1: [full("q1-s1", "(c)")],
  q2: [full("q2-s1", "V = IR"), full("q2-s2", "R = V/I = 12/3"), { ...full("q2-s3", "R = 4"), verdict: "partial", marks: 0.5, mistake: "missing_unit", reason: "The unit is missing." }],
  q3a: [{ ...full("q3a-s1", "Heat produced depends on current"), verdict: "partial", marks: 0.5, confidence: "medium", mistake: "incomplete", reason: "Only names current." }, full("q3a-s2", "H = I²Rt")],
};

/** Marks the sample answers with the real code. `tamper` changes the proposals first. */
export function markSample(tamper: (p: ModelProposal[], questionId: string) => ModelProposal[] = (p) => p): Result {
  const stepMarks = Object.fromEntries(
    answers
      .filter((a) => a.attempted)
      .map((a) => [
        a.questionId,
        markQuestion({ question: rubric.questions.find((q) => q.id === a.questionId)!, answer: a, transcript, marking: { proposals: tamper(proposals[a.questionId]!, a.questionId) }, generatedBy }),
      ]),
  );
  return computeResult({ copyId: copy.id, rubric, answers, stepMarks, computedAt: AT });
}

/** A gateway that answers from a function. Replies go through the same checks as a real model's. */
export class StubGateway implements ModelGateway {
  constructor(private readonly reply: (request: ModelRequest<z.ZodType>) => unknown) {}

  async run<S extends z.ZodType>(request: ModelRequest<S>): Promise<ModelReply<z.infer<S>>> {
    const checked = checkReply(request, this.reply(request));
    if (!checked.ok) throw new Error(checked.problems.join("; "));
    return { data: checked.data, generatedBy: { ...generatedBy, promptVersion: request.promptVersion }, attempts: 1 };
  }
}
