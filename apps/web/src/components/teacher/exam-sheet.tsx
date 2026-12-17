import { cn } from "@touchstone/ui/lib/utils";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import type { CopySummary, Exam, Rubric } from "@/lib/data";
import { EXAM_KIND_LABEL, examStages, nextActionLabel, nextStage } from "@/lib/exam-progress";
import { examHref, splitTitle } from "@/lib/teacher-desk";

/** A red-pen tick, drawn in when the sheet appears. */
function Tick({ at }: { at: number }) {
  return (
    <svg viewBox="0 0 22 18" aria-hidden="true" className="h-4 w-5 overflow-visible text-redpen">
      <path
        d="M2 9.5 L8 15.5 L20 2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-draw"
        style={{ animationDelay: `${at}s`, ["--len" as string]: 30 }}
      />
    </svg>
  );
}

/**
 * One exam of a course as a pile of answer books: its number in the course
 * written in the margin, and the five stages of marking with red ticks.
 */
export function ExamSheet({
  exam,
  rubric,
  copies,
  courseId,
  position,
  index = 0,
}: {
  exam: Exam;
  courseId: string;
  /** 1 for the course's first exam, and so on. */
  position: number;
  rubric: Rubric | undefined;
  copies: CopySummary[];
  index?: number;
}) {
  const stages = examStages(exam, rubric, copies);
  const next = nextStage(stages);
  const doneCount = stages.filter((s) => s.done).length;
  const { name: title, note } = splitTitle(exam.title);
  const href = examHref(courseId, exam.id);
  const created = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(exam.createdAt));
  const base = 0.3 + index * 0.15;

  return (
    <article className="relative animate-rise" style={{ animationDelay: `${base}s` }} aria-labelledby={`exam-${exam.id}`}>
      {/* the rest of the pile */}
      <div aria-hidden="true" className="absolute inset-0 translate-x-2.5 translate-y-2.5 rotate-[0.7deg] border border-border bg-paper-deep dark:bg-[oklch(0.19_0.012_258)]" />
      <div aria-hidden="true" className="absolute inset-0 translate-x-1 translate-y-1 -rotate-[0.4deg] border border-border bg-card" />

      <div className="margin-rule relative border border-border shadow-[0_22px_44px_-30px_oklch(0.3_0.05_60/0.55)] [--margin:4.5rem] sm:[--margin:6rem] dark:shadow-[0_22px_50px_-24px_oklch(0_0_0/0.8)]">
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[6rem_minmax(0,1fr)]">
          {/* margin: which exam of the course this is */}
          <div className="flex flex-col items-center pt-6" aria-hidden="true">
            <span className="font-mono text-[0.55rem] tracking-widest text-muted-foreground uppercase">Exam</span>
            <span className="mt-1 font-display text-4xl leading-none text-gold-deep tabular-nums sm:text-5xl dark:text-gold">{position}</span>
          </div>

          <div className="min-w-0 px-5 pt-6 pb-6 sm:px-8">
            {/* title row */}
            <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
              <div className="min-w-0">
                <p className="font-mono text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">
                  {EXAM_KIND_LABEL[exam.kind]} · {exam.maxMarks} marks · Added {created}
                </p>
                <h2 id={`exam-${exam.id}`} className="mt-2 font-display text-[1.85rem] leading-tight text-balance sm:text-4xl">
                  <Link href={href} className="outline-none hover:underline hover:decoration-gold hover:decoration-2 hover:underline-offset-[6px] focus-visible:underline">
                    {title}
                  </Link>
                </h2>
                {note ? <p className="mt-1 text-sm text-muted-foreground">{note}</p> : null}
              </div>

            </div>

            {/* the five stages */}
            <div className="mt-7 border-t border-dashed border-border pt-5">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase">Marking progress</h3>
                <p className="font-hand text-lg text-redpen" aria-label={`${doneCount} of ${stages.length} stages done`}>
                  {doneCount}/{stages.length}
                </p>
              </div>
              <ol className="mt-3 grid gap-px border border-border bg-border sm:grid-cols-5">
                {stages.map((s, i) => {
                  const isNext = s.key === next?.key;
                  return (
                    <li
                      key={s.key}
                      className={cn("relative flex items-start gap-3 bg-card px-3.5 py-3 sm:flex-col sm:gap-2", isNext && "bg-[color-mix(in_srgb,var(--gold)_16%,var(--card))] shadow-[inset_0_3px_0_var(--gold)]")}
                      aria-current={isNext ? "step" : undefined}
                    >
                      <span className="grid h-5 w-5 shrink-0 place-items-center">
                        {s.done ? (
                          <Tick at={base + 0.5 + i * 0.15} />
                        ) : (
                          <span aria-hidden="true" className={cn("size-3.5 border", isNext ? "border-gold-deep bg-gold/60 dark:border-gold" : "border-foreground/30")} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{s.label}</p>
                        <p className={cn("text-[0.82rem] text-muted-foreground", isNext && "text-foreground/80")}>{s.detail}</p>
                        <span className="sr-only">{s.done ? "Done" : isNext ? "Next" : "Not yet"}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* next step */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <p className="text-[0.95rem]">
                {next ? (
                  <>
                    <span className="font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase">Next · </span>
                    {nextActionLabel(next, copies)}
                  </>
                ) : (
                  <span className="font-hand text-xl text-redpen">All done. Results are out.</span>
                )}
              </p>
              <Link
                href={href}
                className="group inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                Open exam
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
