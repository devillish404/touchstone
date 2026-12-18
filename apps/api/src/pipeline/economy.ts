import type { Answer, Question, Transcript, Rubric, ModelMarking, Word } from "@touchstone/shared";

// Read only explicit, complete Q-number labels at the start of OCR lines.
// Record positions directly. Searching for repeated answers such as "B" loses provenance.
export function labelledAnswers(rubric: Rubric, transcript: Transcript): Answer[] | undefined {
  const { words, copyId } = transcript;
  if (!words.length) return;
  const result: Answer[] = [];
  let current: Question | undefined;
  let span: Word[] = [];
  function save() {
    if (!current || !span.length) return false;
    const text = span.map((w) => w.text).join(" ");
    if (text.length > 20000) return false;
    result.push({ copyId, labelled: true, questionId: current.id, attempted: true, order: result.length, text, wordIds: span.map((w) => w.id) });
    span = [];
    return true;
  }
  for (const [i, w] of words.entries()) {
    const previous = words[i - 1];
    const start = !previous || previous.page !== w.page || previous.line !== w.line;
    const label = start && /^Q(\d+)[.):]?$/i.exec(w.text);
    if (label) {
      if (current && !save()) return;
      current = rubric.questions.find((q) => q.number === label[1]);
      if (!current || w.confidence < 0.95 || result.some((a) => a.questionId === current!.id)) return;
    } else {
      if (!current) {
        return;
      }
      span.push(w);
    }
  }
  if (!save() || result.length !== rubric.questions.length) return;
  return result;
}

// Never treat a near match, a substring, an OCR guess or a missing span as a verified answer.
export function keyProposal(question: Question, words: Word[]): ModelMarking | undefined {
  const keys = question.exactAnswers;
  const step = question.steps[0];
  if (!keys || question.steps.length !== 1 || !step || step.partialAllowed) return;
  const text = words
    .map((w) => w.text)
    .join(" ")
    .normalize("NFC")
    .trim();
  const yes = keys.some((k) => k.normalize("NFC").trim() === text);
  const clear = words.length > 0 && words.every((w) => w.confidence >= 0.95);
  const definiteMiss = question.kind === "mcq" && /^[A-Z]$/.test(text) && keys.every((k) => /^[A-Z]$/.test(k));
  return {
    proposals: [
      {
        stepId: step.id,
        mistake: null,
        marks: yes && clear ? step.marks : 0,
        verdict: yes && clear ? "full" : "none",
        confidence: clear && (yes || definiteMiss) ? "high" : "low",
        reason: !clear
          ? "Check the original scan."
          : yes
            ? "Matches the locked key."
            : definiteMiss
              ? "Different option from the locked key."
              : "Check this variant against the key.",
        evidence: text && text.length <= 2000 ? { type: "quote", text } : { type: "none" },
      },
    ],
  };
}
