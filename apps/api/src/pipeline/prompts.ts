import type { Answer, Question, Rubric, Transcript } from "@touchstone/shared";

/**
 * Prompts for each model task. Bump the version whenever the wording changes:
 * it is stored with every proposal (GeneratedBy.promptVersion).
 *
 * The model only ever sees the copy's label-free text and page images: no
 * name, roll number or student id is ever in a prompt.
 */

/** The transcript as numbered lines, page by page, as the model reads it. */
export function transcriptText(transcript: Transcript): string {
  const lines: string[] = [];
  let page = -1;
  let line = -1;
  for (const w of transcript.words) {
    if (w.page !== page) {
      lines.push(`--- page ${w.page} ---`); // 0-based, the same numbering as region evidence
      page = w.page;
      line = -1;
    }
    if (w.line !== line) {
      lines.push(w.text);
      line = w.line;
    } else {
      lines[lines.length - 1] += ` ${w.text}`;
    }
  }
  return lines.join("\n");
}

// ---------- Split ----------

export const SPLIT_PROMPT_VERSION = "split-v1";

export const SPLIT_SYSTEM = `You help an instructor mark a handwritten college exam answer book.
You get the exam's question list and the text read from the student's pages (OCR, which can contain mistakes).
Say which part of the text answers which question.

Rules:
- Use the question numbers exactly as listed.
- "text" must be copied exactly from the OCR text, including its mistakes. Do not fix, summarise or reword it.
- Students label answers in many ways ("Q2", "2.", "Ans 2", "2(b)"). Students may answer in any order.
- A question that was not answered has attempted false and text "".
- Include every question in the list, once.`;

export function splitInput(rubric: Rubric, transcript: Transcript): string {
  const questions = rubric.questions.map((q) => `${q.number}${q.section ? ` (${q.section})` : ""}: ${q.text}`).join("\n");
  return `QUESTIONS\n${questions}\n\nOCR TEXT OF THE ANSWER BOOK\n${transcriptText(transcript)}`;
}

// ---------- Mark ----------

export const MARK_PROMPT_VERSION = "mark-v1";

export const MARK_SYSTEM = `You are an experienced college examiner marking one handwritten answer against a fixed rubric.
The rubric is final. Mark each rubric step on its own; never give a total.

For every step return:
- verdict: "full", "partial" or "none".
- marks: between 0 and the step's marks, in half-mark steps. Partial marks only if the step allows them.
- evidence: the exact words from the student's answer that earn the marks, as {"type":"quote","text":...}.
  Copy the words exactly as they appear in the OCR text below, mistakes included, so they can be found again.
  Keep a quote short: the few words that show the step, not the whole answer.
  For a diagram or anything not in the text, use {"type":"region","page":<0-based page>,"box":{x,y,w,h as fractions of the page}}.
  If nothing earns the step, use {"type":"none"} and 0 marks.
- confidence: "high" only if you are sure; "medium" or "low" if the handwriting or the reasoning is unclear.
- mistake: for lost marks, one of omitted, wrong_concept, calculation_slip, incomplete, missing_unit; otherwise null.
- reason: one short sentence a student would understand.

Accept other correct methods and the answers listed under "also accept". Do not reward length or neatness.
Judge what is written, not what the student probably meant.`;

export function markInput(question: Question, answer: Answer, answerText: string): string {
  const steps = question.steps
    .map(
      (s) =>
        `- id ${s.id} (${s.kind}, ${s.marks} mark${s.marks === 1 ? "" : "s"}, ${s.partialAllowed ? "partial allowed" : "all or nothing"}): ${s.description}` +
        (s.acceptable.length > 0 ? `\n  also accept: ${s.acceptable.join(" | ")}` : ""),
    )
    .join("\n");
  return [
    `QUESTION ${question.number} (${question.maxMarks} marks, topic: ${question.topic})`,
    question.text,
    "",
    "RUBRIC STEPS",
    steps,
    "",
    "STUDENT'S ANSWER (OCR text)",
    answer.attempted ? answerText : "(not attempted)",
  ].join("\n");
}

// ---------- Feedback (only for questions that lost marks) ----------

export const FEEDBACK_PROMPT_VERSION = "feedback-v1";

export const FEEDBACK_SYSTEM = `You write feedback for a college student on one marked answer.
In two short sentences at most, say where marks were lost and what to do next time.
Plain words, no praise padding, no mention of marks you were not given. Address the student as "you" or use the imperative.`;

export function feedbackInput(question: Question, steps: ReadonlyArray<{ description: string; worth: number; got: number; reason: string }>): string {
  const lines = steps.map((s) => `- ${s.description}: ${s.got}/${s.worth}. ${s.reason}`).join("\n");
  return `QUESTION ${question.number}: ${question.text}\n\nSTEP MARKS\n${lines}`;
}
