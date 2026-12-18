import { draftFromLines } from "./structured-draft";
import type { Reader } from "./reader";
import { ModelRubricDraft, Rubric, type Question } from "@touchstone/shared";
import type { Files } from "../data/files";
import type { Store } from "../data/store";
import type { ContentPart, ModelGateway } from "../model";
import type { RenderedPage } from "../pdf/pdf-to-pages";

/**
 * Drafts a rubric from the question paper (and the marking scheme, if any).
 * The model proposes questions and steps; code gives them ids and checks that
 * each question's steps add up. The instructor then edits and locks it.
 */

export const DRAFT_PROMPT_VERSION = "draft-v1";

export const DRAFT_SYSTEM = `You turn a college exam's question paper into a marking rubric for step-by-step marking.
For each question (and each sub-part that carries its own marks), give:
- number exactly as printed ("2", "3(a)", "4.ii"), section if the paper has parts, else null.
- kind, the full question text, a short topic (2-5 words) and the marks printed on the paper.
- steps that each earn marks: what the answer must show, how many marks, other acceptable answers,
  and whether partial marks make sense. Step marks must add up exactly to the question's marks.
  Use half-mark steps at the finest.
- source "scheme" for steps taken from the marking scheme; "ai_suggested" for steps you added.
- choiceGroup: the same short label (e.g. "Q3") on every alternative of an internal "OR" choice, else null.
Do not invent questions that are not on the paper.`;

/** Model draft → rubric questions with ids ("q1", "q1-s1"…), in paper order. */
export function questionsFromDraft(draft: ModelRubricDraft): Question[] {
  return draft.questions.map((q, qi) => {
    const id = `q${qi + 1}`;
    return {
      id,
      number: q.number,
      ...(q.section ? { section: q.section } : {}),
      kind: q.kind,
      text: q.text,
      topic: q.topic,
      maxMarks: q.maxMarks,
      ...(q.choiceGroup ? { choiceGroup: q.choiceGroup } : {}),
      steps: q.steps.map((s, si) => ({ ...s, id: `${id}-s${si + 1}` })),
    };
  });
}

/** Problems the model can fix: step marks that don't add up, repeated numbers. */
export function draftProblems(draft: ModelRubricDraft): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const q of draft.questions) {
    const sum = q.steps.reduce((acc, s) => acc + s.marks, 0);
    if (sum !== q.maxMarks) problems.push(`Question ${q.number}: steps add up to ${sum}, but it is worth ${q.maxMarks}`);
    if (seen.has(q.number)) problems.push(`Question ${q.number} appears twice`);
    seen.add(q.number);
  }
  return problems;
}

export async function draftRubric(
  deps: { store: Store; files: Files; gateway: ModelGateway; reader?: Reader; now: () => Date },
  input: { examId: string; version: number },
  renderPages: (pdf: Uint8Array) => AsyncGenerator<RenderedPage>,
): Promise<Rubric> {
  const current = await deps.store.getRubric(input.examId, input.version);
  if (!current || current.status !== "drafting") throw new Error(`Rubric v${input.version} of exam ${input.examId} is not being drafted`);
  const exam = await deps.store.getExam(input.examId);
  if (!exam?.questionPaperKey) throw new Error("The exam has no question paper");

  try {
    const reader = deps.reader;
    if (reader?.source === "textract" && ["review", "nli"].includes(process.env.JUDGMENT ?? "")) {
      const lines = async (key: string) => {
        const pages = [];
        for await (const page of renderPages(await deps.files.get(key))) {
          if (!page.jpeg) throw new Error("No readable page");
          pages.push(await reader.readPage({ index: page.index, jpeg: page.jpeg }));
        }
        return pages.flat();
      };
      const questions = draftFromLines(await lines(exam.questionPaperKey), exam.markingSchemeKey ? await lines(exam.markingSchemeKey) : []);
      const draft = Rubric.parse({ ...current, status: "draft", questions });
      await deps.store.putRubric(draft);
      return draft;
    }
    const content: ContentPart[] = [];
    for (const [label, key] of [
      ["QUESTION PAPER", exam.questionPaperKey],
      ["MARKING SCHEME", exam.markingSchemeKey],
    ] as const) {
      if (!key) continue;
      content.push({ type: "text", text: label });
      for await (const page of renderPages(await deps.files.get(key))) content.push({ type: "image", format: "webp", bytes: page.bytes });
    }
    content.push({ type: "text", text: `The paper is worth ${exam.maxMarks} marks in total. Draft the rubric.` });

    const reply = await deps.gateway.run({
      task: "draft_rubric",
      promptVersion: DRAFT_PROMPT_VERSION,
      system: DRAFT_SYSTEM,
      content,
      schema: ModelRubricDraft,
      validate: (d) => {
        const problems = draftProblems(d);
        if (problems.length > 0) throw new Error(problems.join("; "));
      },
      fixtureKey: exam.id,
      maxTokens: 4096,
    });
    const draft = Rubric.parse({ ...current, status: "draft", questions: questionsFromDraft(reply.data) });
    await deps.store.putRubric(draft);
    return draft;
  } catch (e) {
    const failed: Rubric = { ...current, status: "failed", failReason: (e instanceof Error ? e.message : String(e)).slice(0, 500) };
    await deps.store.putRubric(failed);
    return failed;
  }
}
