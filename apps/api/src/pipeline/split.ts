import type { Answer, ModelSplit, Rubric, Transcript, Word } from "@touchstone/shared";
import { findQuote, normalise } from "../marking/find-quote";

/**
 * The model says which text answers which question; code finds that text in
 * the transcript and records the word ids, so marks can point at the scan.
 */

/** Unknown or repeated question numbers in the model's split. The gateway sends these back once. */
export function splitProblems(rubric: Rubric, split: ModelSplit): string[] {
  const known = new Set(rubric.questions.map((q) => q.number));
  const seen = new Set<string>();
  const problems: string[] = [];
  for (const a of split.answers) {
    if (!known.has(a.questionNumber)) problems.push(`Question "${a.questionNumber}" is not in the rubric`);
    if (seen.has(a.questionNumber)) problems.push(`Question "${a.questionNumber}" appears twice`);
    seen.add(a.questionNumber);
    if (a.attempted && a.text.trim() === "") problems.push(`Question "${a.questionNumber}" is attempted but has no text`);
  }
  return problems;
}

/** Enough words from one end of a text to make a distinctive quote (about 24 characters). */
function edgeQuote(tokens: readonly string[], fromEnd: boolean): string {
  const picked: string[] = [];
  const list = fromEnd ? [...tokens].reverse() : tokens;
  for (const t of list) {
    picked.push(t);
    if (normalise(picked.join("")).length >= 24) break;
  }
  return (fromEnd ? picked.reverse() : picked).join(" ");
}

/**
 * Where `text` sits in the transcript, as a run of whole words.
 * Exact match first; otherwise match its first and last few words and take everything between.
 * Returns [] if it can't be placed.
 */
export function locateText(text: string, words: readonly Word[]): Word[] {
  if (normalise(text) === "") return [];
  const exact = findQuote(text, words, 1);
  const idx = new Map(words.map((w, i) => [w.id, i]));
  if (exact.found) return exact.wordIds.map((id) => words[idx.get(id)!]!);

  const tokens = text.split(/\s+/).filter(Boolean);
  const head = findQuote(edgeQuote(tokens, false), words);
  const tail = findQuote(edgeQuote(tokens, true), words);
  if (!head.found || !tail.found) return [];
  const from = idx.get(head.wordIds[0]!)!;
  const to = idx.get(tail.wordIds.at(-1)!)!;
  return from <= to ? words.slice(from, to + 1) : [];
}

export interface SplitOutcome {
  answers: Answer[];
  /** Question numbers whose text couldn't be placed in the transcript. */
  unplaced: string[];
}

/** One Answer per rubric question, in rubric order. Missing questions count as not attempted. */
export function answersFromSplit(rubric: Rubric, split: ModelSplit, transcript: Transcript): SplitOutcome {
  const byNumber = new Map(split.answers.map((a) => [a.questionNumber, a]));
  const unplaced: string[] = [];
  const placed = rubric.questions.map((q) => {
    const a = byNumber.get(q.number);
    if (!a || !a.attempted || a.text.trim() === "") return { q, attempted: false, text: "", words: [] as Word[] };
    const words = locateText(a.text, transcript.words);
    if (words.length === 0) unplaced.push(q.number);
    return { q, attempted: true, text: a.text, words };
  });

  // Order = position of the answer's first word in the script (unplaced answers go last, in rubric order).
  const position = new Map(transcript.words.map((w, i) => [w.id, i]));
  const attempted = placed
    .filter((p) => p.attempted)
    .map((p, rubricIndex) => ({ p, at: p.words.length > 0 ? position.get(p.words[0]!.id)! : Number.MAX_SAFE_INTEGER, rubricIndex }))
    .sort((a, b) => a.at - b.at || a.rubricIndex - b.rubricIndex);
  const orderOf = new Map(attempted.map((x, i) => [x.p.q.id, i]));

  const answers = placed.map(
    (p): Answer => ({
      copyId: transcript.copyId,
      questionId: p.q.id,
      attempted: p.attempted,
      ...(p.attempted ? { order: orderOf.get(p.q.id)! } : {}),
      text: p.text,
      wordIds: p.words.map((w) => w.id),
    }),
  );
  return { answers, unplaced };
}
