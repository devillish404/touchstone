import { labelledAnswers, keyProposal } from "./economy";
import { ModelFeedback, ModelMarking, ModelSplit, finalStepMarks, type Page, type Rubric } from "@touchstone/shared";
import { getTranscript, keys, putTranscript, type Files } from "../data/files";
import type { Store } from "../data/store";
import { computeResult } from "../marking/compute-result";
import { answerWords, assertCoversSteps, markQuestion } from "../marking/mark-question";
import type { ContentPart, ModelGateway } from "../model";
import type { RenderedPage } from "../pdf/pdf-to-pages";
import {
  FEEDBACK_PROMPT_VERSION,
  FEEDBACK_SYSTEM,
  MARK_PROMPT_VERSION,
  MARK_SYSTEM,
  SPLIT_PROMPT_VERSION,
  SPLIT_SYSTEM,
  feedbackInput,
  markInput,
  splitInput,
} from "./prompts";
import { joinPages, type Reader } from "./reader";
import { answersFromSplit, splitProblems } from "./split";

/**
 * The marking pipeline, one function per Step Functions state.
 * Each takes what it needs as arguments (store, files, model, reader), so the
 * whole pipeline runs in tests with in-memory twins and recorded replies.
 * Lambda handlers (src/handlers) only wire real AWS clients to these.
 */

export interface PipelineDeps {
  store: Store;
  files: Files;
  gateway: ModelGateway;
  reader: Reader;
  now: () => Date;
}

/** What the state machine passes from step to step. */
export interface CopyRef {
  copyId: string;
  rubricVersion: number;
}

/** The longest an answer's page images may be sent to the model (cost guard). */
const MAX_IMAGES_PER_QUESTION = 4;

const iso = (deps: Pick<PipelineDeps, "now">) => deps.now().toISOString();

async function loadCopy(deps: Pick<PipelineDeps, "store">, copyId: string) {
  const copy = await deps.store.getCopy(copyId);
  if (!copy) throw new Error(`Copy ${copyId} not found`);
  return copy;
}

async function loadRubric(deps: Pick<PipelineDeps, "store">, examId: string, version: number): Promise<Rubric> {
  const rubric = await deps.store.getRubric(examId, version);
  if (!rubric || rubric.status !== "locked") throw new Error(`Rubric v${version} of exam ${examId} is not locked`);
  return rubric;
}

/** 1. PDF → page images (WebP to show, JPEG for Textract). */
export async function prepare(
  deps: Pick<PipelineDeps, "store" | "files" | "now">,
  ref: CopyRef,
  renderPages: (pdf: Uint8Array) => AsyncGenerator<RenderedPage>,
): Promise<CopyRef> {
  const copy = await deps.store.updateCopy(ref.copyId, (c) => ({ ...c, status: "reading", updatedAt: iso(deps) }));
  // A regrade always uses the original pages and transcript.
  if (copy.pages.length && (await deps.files.head(keys.transcript(copy.id))) && (await getTranscript(deps.files, copy.id)).words.length)
    return ref;
  const pdf = await deps.files.get(copy.pdfKey);
  const pages: Page[] = [];
  for await (const p of renderPages(pdf)) {
    const imageKey = keys.page(copy.id, p.index);
    await deps.files.put(imageKey, p.bytes, p.contentType);
    if (p.jpeg) await deps.files.put(keys.ocrPage(copy.id, p.index), p.jpeg, "image/jpeg");
    pages.push({ index: p.index, imageKey, width: p.width, height: p.height });
  }
  await deps.store.updateCopy(copy.id, (c) => ({ ...c, pages, updatedAt: iso(deps) }));
  return ref;
}

/** 2. Page images → transcript (words, positions, OCR confidence). */
export async function read(deps: Pick<PipelineDeps, "store" | "files" | "reader" | "now">, ref: CopyRef): Promise<CopyRef> {
  const copy = await loadCopy(deps, ref.copyId);
  if ((await deps.files.head(keys.transcript(copy.id))) && (await getTranscript(deps.files, copy.id)).words.length) return ref;
  const pages = [];
  for (const page of copy.pages) {
    const jpeg = deps.reader.source === "fixture" ? new Uint8Array() : await deps.files.get(keys.ocrPage(copy.id, page.index));
    pages.push(await deps.reader.readPage({ index: page.index, jpeg }));
  }
  await putTranscript(deps.files, { copyId: copy.id, source: deps.reader.source, words: joinPages(pages), createdAt: iso(deps) });
  return ref;
}

/** 3. Transcript → one answer per question. Returns the attempted questions for the map step. */
export async function split(deps: PipelineDeps, ref: CopyRef): Promise<CopyRef & { questionIds: string[] }> {
  const copy = await loadCopy(deps, ref.copyId);
  const rubric = await loadRubric(deps, copy.examId, ref.rubricVersion);
  const transcript = await getTranscript(deps.files, copy.id);

  if (!transcript.words.length) throw new Error("No readable answers. Check the scan.");
  const direct = deps.reader.source === "fixture" ? undefined : labelledAnswers(rubric, transcript);
  let answers = direct;
  if (!answers && deps.reader.source !== "fixture" && ["review", "nli"].includes(process.env.JUDGMENT ?? "")) {
    answers = rubric.questions.map((q, order) => ({ questionId: q.id, order, copyId: copy.id, attempted: true, wordIds: [], text: "" }));
  }
  if (!answers) {
    const reply = await deps.gateway.run({
      task: "split",
      promptVersion: SPLIT_PROMPT_VERSION,
      system: SPLIT_SYSTEM,
      content: [{ type: "text", text: splitInput(rubric, transcript) }],
      schema: ModelSplit,
      validate: (s) => {
        const problems = splitProblems(rubric, s);
        if (problems.length > 0) throw new Error(problems.join("; "));
      },
      fixtureKey: copy.id,
      maxTokens: 4096,
    });

    answers = answersFromSplit(rubric, reply.data, transcript).answers;
    if (deps.reader.source !== "fixture") {
      // Repeated text must not earn marks on the same evidence twice.
      const seen = new Set<string>();
      for (const a of answers) {
        if (!a.attempted || !a.wordIds.length || a.wordIds.some((id) => seen.has(id))) {
          a.wordIds = [];
          a.attempted = true;
          a.text = "";
          a.order ??= answers.length;
        } else for (const id of a.wordIds) seen.add(id);
      }
    }
  }
  await deps.store.putAnswers(copy.id, answers);
  await deps.store.updateCopy(copy.id, (c) => ({ ...c, status: "marking", updatedAt: iso(deps) }));
  return { ...ref, questionIds: answers.filter((a) => a.attempted).map((a) => a.questionId) };
}

/** 4. One attempted question: model proposals → step marks decided by code. */
export async function mark(deps: PipelineDeps, input: CopyRef & { questionId: string }): Promise<{ questionId: string; steps: number }> {
  const copy = await loadCopy(deps, input.copyId);
  const rubric = await loadRubric(deps, copy.examId, input.rubricVersion);
  const question = rubric.questions.find((q) => q.id === input.questionId);
  if (!question) throw new Error(`Question ${input.questionId} is not in rubric v${rubric.version}`);
  if (deps.reader.source !== "fixture") {
    const previous = await deps.store.getQuestionMarks(copy.id, question.id);
    if (previous?.rubricVersion === rubric.version) return { questionId: question.id, steps: previous.steps.length };
  }
  const answer = (await deps.store.getAnswers(copy.id)).find((a) => a.questionId === question.id);
  if (!answer?.attempted) throw new Error(`Question ${question.number} was not attempted`);
  const transcript = await getTranscript(deps.files, copy.id);

  const words = answerWords(answer, transcript);
  const keyed = answer.labelled ? keyProposal(question, words) : undefined;
  const manual: ModelMarking = {
    proposals: question.steps.map((step) => ({
      stepId: step.id,
      mistake: null,
      verdict: "none",
      marks: 0,
      confidence: "low",
      evidence: { type: "none" },
      reason: words.length ? "Instructor judgement required." : "No reliable answer span. Review the scan before awarding marks.",
    })),
  };
  const local = !words.length ? manual : (keyed ?? (deps.reader.source !== "fixture" && process.env.JUDGMENT === "review" ? manual : undefined));
  const visual = question.steps.some((s) => s.kind === "diagram" || s.kind === "formula") || words.some((w) => w.confidence < 0.85);
  const pageIndexes = process.env.JUDGMENT !== "nli" && visual && !local ? [...new Set(words.map((w) => w.page))].slice(0, MAX_IMAGES_PER_QUESTION) : [];
  const images: ContentPart[] = [];
  if (deps.reader.source !== "fixture") {
    for (const i of pageIndexes) {
      const page = copy.pages.find((p) => p.index === i);
      if (page) images.push({ type: "image", format: "webp", bytes: await deps.files.get(page.imageKey) });
    }
  }

  const reply = local
    ? { data: local, generatedBy: { modelId: local === manual ? "review" : "locked-key", promptVersion: "rules-1", at: iso(deps) } }
    : await deps.gateway.run({
        task: "mark",
        assessment: { question, words },
        promptVersion: MARK_PROMPT_VERSION,
        system: MARK_SYSTEM,
        content: [...images, { type: "text", text: markInput(question, answer, words.map((w) => w.text).join(" ")) }],
        schema: ModelMarking,
        validate: (m) => assertCoversSteps(question, m),
        fixtureKey: `${copy.id}/${question.id}`,
        maxTokens: 4000,
      });

  const steps = markQuestion({ question, answer, transcript, marking: reply.data, generatedBy: reply.generatedBy, words });

  // Feedback only where marks were lost. Code decides that; the model only words it.
  const got = steps.reduce((sum, s) => sum + finalStepMarks(s), 0);
  let feedback: string | undefined;
  if (got < question.maxMarks && deps.reader.source !== "fixture") {
    if (local !== manual)
      feedback = steps
        .filter((s, i) => s.marks < question.steps[i]!.marks)
        .map((s) => s.proposal.reason)
        .join(" ")
        .slice(0, 1000);
  } else if (got < question.maxMarks) {
    const fb = await deps.gateway.run({
      task: "feedback",
      promptVersion: FEEDBACK_PROMPT_VERSION,
      system: FEEDBACK_SYSTEM,
      content: [
        {
          type: "text",
          text: feedbackInput(
            question,
            question.steps.map((s, i) => ({
              description: s.description,
              worth: s.marks,
              got: steps[i]!.marks,
              reason: steps[i]!.proposal.reason,
            })),
          ),
        },
      ],
      schema: ModelFeedback,
      fixtureKey: `${copy.id}/${question.id}`,
      maxTokens: 400,
    });
    feedback = fb.data.feedback;
  }

  await deps.store.putQuestionMarks(copy.id, {
    questionId: question.id,
    rubricVersion: rubric.version,
    steps,
    ...(feedback !== undefined ? { feedback } : {}),
  });
  return { questionId: question.id, steps: steps.length };
}

/** The error Step Functions hands to a Catch, reduced to one plain line for the instructor. */
export function failReasonOf(error: unknown): string {
  const e = error as { Error?: string; Cause?: string } | undefined;
  let message = e?.Error ?? "Unknown error";
  try {
    const cause = JSON.parse(e?.Cause ?? "{}") as { errorMessage?: string };
    if (cause.errorMessage) message = `${message}: ${cause.errorMessage}`;
  } catch {
    if (e?.Cause) message = `${message}: ${e.Cause}`;
  }
  return message.slice(0, 500);
}

/** 5. Adds up the copy (code only) and sets its status. With `error`, records the failure instead. */
export async function finish(
  deps: Pick<PipelineDeps, "store" | "now">,
  input: CopyRef & { error?: unknown },
): Promise<{ copyId: string; status: string }> {
  if (input.error !== undefined) {
    const failReason = failReasonOf(input.error);
    await deps.store.updateCopy(input.copyId, (c) => ({ ...c, status: "failed", failReason, updatedAt: iso(deps) }));
    return { copyId: input.copyId, status: "failed" };
  }

  const copy = await loadCopy(deps, input.copyId);
  const rubric = await loadRubric(deps, copy.examId, input.rubricVersion);
  const answers = await deps.store.getAnswers(copy.id);
  const marked = (await deps.store.listQuestionMarks(copy.id)).filter((m) => m.rubricVersion === rubric.version);
  const result = computeResult({
    copyId: copy.id,
    rubric,
    answers,
    stepMarks: Object.fromEntries(marked.map((m) => [m.questionId, m.steps])),
    feedback: Object.fromEntries(marked.flatMap((m) => (m.feedback ? [[m.questionId, m.feedback]] : []))),
    computedAt: iso(deps),
  });
  await deps.store.putResult(result);
  const status = result.flaggedCount > 0 ? "needs_review" : "marked";
  await deps.store.updateCopy(copy.id, (c) => {
    const { failReason: _cleared, ...rest } = c;
    return { ...rest, status, updatedAt: iso(deps) };
  });
  return { copyId: copy.id, status };
}
