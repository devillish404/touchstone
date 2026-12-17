import { QUOTE_MATCH_THRESHOLD, type EvidenceCheck, type Word } from "@touchstone/shared";

/**
 * Finds the model's quote in the student's answer (docs/CONTRACT.md, "Finding a quote").
 *
 * Plain code, no model: this is what makes "every mark carries a quote" true.
 * Both texts are normalised, then compared with spaces removed, because OCR
 * spacing in handwriting is unreliable ("V=IR" and "V = IR" are the same answer).
 */

/** Symbols that look alike in handwriting and OCR output, mapped to one spelling. */
const LOOK_ALIKES: ReadonlyArray<readonly [RegExp, string]> = [
  [/[×✕✖]/g, "x"],
  [/[−–—‐‑]/g, "-"],
  [/[Ωω]/g, "ohm"],
  [/[‘’‚′]/g, "'"],
  [/[“”„″]/g, '"'],
  [/÷/g, "/"],
];

/** NFC, lower case, look-alike symbols unified, all whitespace removed. */
export function normalise(text: string): string {
  let s = text.normalize("NFC").toLowerCase();
  for (const [pattern, replacement] of LOOK_ALIKES) s = s.replace(pattern, replacement);
  return s.replace(/\s+/g, "");
}

/** 1 = identical, 0 = nothing alike. Based on edit distance. */
export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  return 1 - editDistance(a, b) / longest;
}

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  let curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length]!;
}

export interface QuoteMatch extends EvidenceCheck {
  /** How closely the best window matched (1 = exact). 0 if nothing came close. */
  similarity: number;
}

const NOT_FOUND: QuoteMatch = { found: false, wordIds: [], similarity: 0 };

/**
 * Looks for `quote` in the answer's words (in reading order).
 * Exact match first; otherwise the most similar run of whole words, if it
 * reaches QUOTE_MATCH_THRESHOLD. Returns the matching word ids so the review
 * screen can highlight them on the scan.
 */
export function findQuote(quote: string, words: readonly Word[], threshold = QUOTE_MATCH_THRESHOLD): QuoteMatch {
  const target = normalise(quote);
  if (target.length === 0 || words.length === 0) return NOT_FOUND;

  const parts = words.map((w) => normalise(w.text));
  const starts: number[] = []; // where each word starts in the joined text
  let joined = "";
  for (const p of parts) {
    starts.push(joined.length);
    joined += p;
  }

  const exactAt = joined.indexOf(target);
  if (exactAt >= 0) {
    const from = wordAt(starts, exactAt);
    const to = wordAt(starts, exactAt + target.length - 1);
    return matchOf(words, from, to, 1);
  }

  // Fuzzy: every run of whole words whose length is close to the quote's.
  const minLen = Math.floor(target.length * threshold);
  const maxLen = Math.ceil(target.length / threshold);
  let best = { score: 0, from: -1, to: -1 };
  for (let from = 0; from < parts.length; from++) {
    let text = "";
    for (let to = from; to < parts.length; to++) {
      text += parts[to];
      if (text.length > maxLen) break;
      if (text.length < minLen) continue;
      const score = similarity(text, target);
      if (score > best.score) best = { score, from, to };
    }
  }
  if (best.from < 0 || best.score < threshold) return { ...NOT_FOUND, similarity: best.score };
  return matchOf(words, best.from, best.to, best.score);
}

/** Index of the word that contains character `pos` of the joined text. */
function wordAt(starts: readonly number[], pos: number): number {
  let i = 0;
  while (i + 1 < starts.length && starts[i + 1]! <= pos) i++;
  return i;
}

function matchOf(words: readonly Word[], from: number, to: number, score: number): QuoteMatch {
  const hit = words.slice(from, to + 1);
  return {
    found: true,
    wordIds: hit.map((w) => w.id),
    minOcrConfidence: Math.min(...hit.map((w) => w.confidence)),
    similarity: score,
  };
}
