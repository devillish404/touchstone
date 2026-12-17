"use client";

import type { CopyDetail, StepMark } from "@touchstone/shared";
import { useMemo } from "react";

import { CopyPages } from "@/components/review/copy-pages";
import { marksLabel } from "@/lib/copy-status";
import { MISTAKE_LABEL, handMarks } from "@/lib/review-labels";

const eyebrow = "font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase";

/** The mark that stands: the instructor's change if they made one, otherwise what code decided. */
const standing = (s: StepMark) => (s.review?.action === "override" && s.review.marks !== undefined ? s.review.marks : s.marks);

/**
 * The student's report: each answer, the marks it earned step by step, and the
 * words from their own answer that earned them. Totals come from the API.
 */
export function StudentReport({ detail }: { detail: CopyDetail }) {
  const result = detail.result!;
  const evidence = useMemo(
    () => new Set(result.questions.flatMap((q) => q.steps.filter((s) => standing(s) > 0).flatMap((s) => s.check.wordIds))),
    [result],
  );
  const attempted = result.questions.filter((q) => q.attempted);

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12">
      <section aria-labelledby="answers-heading" className="min-w-0 animate-rise" style={{ animationDelay: "0.2s" }}>
        <h2 id="answers-heading" className="font-display text-3xl">
          Answer by answer
        </h2>
        <ol className="mt-6 grid gap-8">
          {attempted.map((q, i) => {
            const answer = detail.answers.find((a) => a.questionId === q.questionId);
            return (
              <li key={q.questionId} className="border-t border-border pt-5">
                <div className="flex items-start justify-between gap-4">
                  <h3 className={eyebrow}>
                    Answer {i + 1}
                    {!q.counted ? " · not counted (you answered both sides of an OR choice)" : ""}
                  </h3>
                  {q.counted ? (
                    <p className="shrink-0 tabular-nums" aria-label={`${q.marks} of ${q.maxMarks} marks`}>
                      <span className="font-hand text-2xl text-redpen">{handMarks(q.marks)}</span>
                      <span className="text-muted-foreground"> / {marksLabel(q.maxMarks)}</span>
                    </p>
                  ) : null}
                </div>
                {answer?.text ? <p className="mt-2 border-l-2 border-ink/30 pl-3 font-hand text-lg leading-snug whitespace-pre-line text-ink">{answer.text}</p> : null}
                <ul className="mt-4 grid gap-2.5">
                  {q.steps.map((s) => {
                    const got = standing(s);
                    const p = s.proposal;
                    return (
                      <li key={s.stepId} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-3 border border-border bg-card px-3.5 py-3 text-sm">
                        <span className="font-hand text-xl leading-tight text-redpen tabular-nums" aria-label={`${got} marks`}>
                          {got > 0 ? `+${handMarks(got)}` : "0"}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[0.95rem] leading-snug">{p.reason}</span>
                          {p.evidence.type === "quote" && got > 0 ? (
                            <span className="mt-1 block text-muted-foreground">
                              From your answer: <span className="bg-highlight px-0.5 font-hand text-base text-foreground">{p.evidence.text}</span>
                            </span>
                          ) : null}
                          {p.mistake ? <span className="mt-1 block text-muted-foreground">To work on: {MISTAKE_LABEL[p.mistake].toLowerCase()}</span> : null}
                          {s.review ? <span className="mt-1 block font-hand text-base text-redpen">Checked by your instructor{s.review.note ? `: “${s.review.note}”` : ""}</span> : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {q.feedback ? (
                  <p className="mt-3 text-sm">
                    <span className={eyebrow}>Feedback · </span>
                    <span className="text-ink">{q.feedback}</span>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        {result.questions.some((q) => !q.attempted) ? (
          <p className="mt-6 text-sm text-muted-foreground">Questions you didn&rsquo;t answer, such as the other side of an OR choice, aren&rsquo;t shown.</p>
        ) : null}
      </section>

      <section aria-labelledby="pages-heading" className="min-w-0 animate-rise lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-2" style={{ animationDelay: "0.28s" }}>
        <h2 id="pages-heading" className={eyebrow}>
          Your pages
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Words that earned marks are <span className="bg-highlight px-1 text-foreground">highlighted</span>.
        </p>
        <CopyPages detail={detail} highlight={evidence} />
      </section>
    </div>
  );
}
