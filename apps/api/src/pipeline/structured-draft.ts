import type { Question, Word } from "@touchstone/shared";

/** Retain the examiner's original wording. Ignore headers and match only explicit question numbers. */
function numbered(words: Word[]) {
  const items = new Map<string, string>();
  let current = "";
  const lines = new Map<string, string[]>();
  for (const w of words) {
    const k = w.page + "-" + w.line;
    if (!lines.has(k)) lines.set(k, []);
    lines.get(k)!.push(w.text);
  }
  for (const parts of lines.values()) {
    const text = parts.join(" ");
    const m = /^(?:Q(?:uestion)?\s*)?(\d{1,3})(?:[.):]\s*|\s+-\s+)(.+)$/i.exec(text);
    if (m) {
      current = m[1]!;
      if (items.has(current)) throw new Error("Duplicate question number. Supply a single paper set.");
      items.set(current, m[2]!);
    } else if (current) items.set(current, items.get(current) + " " + text);
  }
  return items;
}

export function draftFromLines(paper: Word[], solution: Word[]): Question[] {
  const questions = numbered(paper),
    keys = numbered(solution);
  if (!questions.size) throw new Error("No numbered questions found. Add questions manually.");
  return Array.from(questions, ([number, text]) => {
    const key = keys.get(number);
    const total = Number(/(\d+(?:\.5)?)\s*(?:marks?|pts?)\b/i.exec(text)?.[1] ?? 1);
    const criteria = Array.from((key ?? "").matchAll(/award\s+(\d+(?:\.5)?)\s+marks?\s+for\s+(.+?)(?=\s+award\s+|$)/gi));
    const parts =
      criteria.length && criteria.reduce((n, m) => n + Number(m[1]), 0) === total
        ? criteria.map((m) => ({ marks: Number(m[1]), description: m[2]! }))
        : [{ marks: total, description: key ?? "Enter the marking criteria before locking." }];
    return {
      id: "q" + number,
      number,
      text,
      topic: "Question " + number,
      maxMarks: total,
      kind: /\bA[.)]\s.+\bB[.)]\s/i.test(text) ? "mcq" : "short",
      steps: parts.map((part, i) => ({
        ...part,
        id: "q" + number + "-s" + (i + 1),
        kind: "point" as const,
        source: key ? ("scheme" as const) : ("teacher" as const),
        acceptable: [],
        partialAllowed: false,
      })),
    };
  });
}
