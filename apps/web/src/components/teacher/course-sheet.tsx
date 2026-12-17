import { cn } from "@touchstone/ui/lib/utils";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { JoinCode } from "@/components/teacher/join-code";
import { ProgressMarks } from "@/components/teacher/progress-marks";
import { TERM_FIGURE, TERM_LABEL, examStages, nextActionLabel, nextStage, yearLabel } from "@/lib/exam-progress";
import { courseHref, deskCounts, examHref, splitTitle, type CourseRow } from "@/lib/teacher-desk";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * One course as a pile of sheets: the term and section in the margin, the
 * course's join code, and a ruled register of its exams.
 */
export function CourseSheet({ row, index = 0 }: { row: CourseRow; index?: number }) {
  const { course, exams, students } = row;
  const { name, note } = splitTitle(course.title);
  const counts = deskCounts(exams);
  const href = courseHref(course.id);
  const base = 0.3 + index * 0.15;

  return (
    <article className="relative animate-rise" style={{ animationDelay: `${base}s` }} aria-labelledby={`course-${course.id}`}>
      <div aria-hidden="true" className="absolute inset-0 translate-x-2.5 translate-y-2.5 rotate-[0.7deg] border border-border bg-paper-deep dark:bg-[oklch(0.19_0.012_258)]" />
      <div aria-hidden="true" className="absolute inset-0 translate-x-1 translate-y-1 -rotate-[0.4deg] border border-border bg-card" />

      <div className="margin-rule relative border border-border shadow-[0_22px_44px_-30px_oklch(0.3_0.05_60/0.55)] [--margin:4.5rem] sm:[--margin:6rem] dark:shadow-[0_22px_50px_-24px_oklch(0_0_0/0.8)]">
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[6rem_minmax(0,1fr)]">
          {/* margin: term and section */}
          <div className="flex flex-col items-center pt-6" aria-hidden="true">
            <span className="font-mono text-[0.55rem] tracking-widest text-muted-foreground uppercase">Sem</span>
            <span className="mt-1 font-display text-4xl leading-none tabular-nums sm:text-5xl">{TERM_FIGURE[course.term]}</span>
            {course.section ? (
              <span className="mt-3 border border-border px-1.5 py-0.5 font-mono text-[0.6rem] tracking-wider text-muted-foreground uppercase">
                Sec {course.section}
              </span>
            ) : null}
          </div>

          <div className="min-w-0 px-5 pt-6 pb-6 sm:px-8">
            <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
              <div className="min-w-0">
                <p className="font-mono text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">
                  <span translate="no">{course.code}</span> · {TERM_LABEL[course.term]} · {yearLabel(course.academicYear)}
                  {course.section ? ` · Section ${course.section}` : ""}
                </p>
                <h2 id={`course-${course.id}`} className="mt-2 font-display text-[1.85rem] leading-tight text-balance sm:text-4xl">
                  <Link href={href} className="outline-none hover:underline hover:decoration-gold hover:decoration-2 hover:underline-offset-[6px] focus-visible:underline">
                    {name}
                  </Link>
                </h2>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {plural(exams.length, "exam")} · {plural(students, "student")} joined
                  {counts.flagged > 0 ? (
                    <>
                      {" "}
                      · <span className="font-medium text-redpen">{plural(counts.flagged, "mark")} to review</span>
                    </>
                  ) : null}
                  {note ? <> · {note}</> : null}
                </p>
              </div>
              <JoinCode code={course.joinCode} className="shrink-0" />
            </div>

            {/* the register of exams */}
            <div className="mt-7 border-t border-dashed border-border pt-4">
              <h3 className="font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase">Exams in this course</h3>
              <ol className="mt-2">
                {exams.map(({ exam, rubric, copies }, i) => {
                  const stages = examStages(exam, rubric, copies);
                  const next = nextStage(stages);
                  return (
                    <li key={exam.id} className="border-b border-border last:border-b-0">
                      <Link
                        href={examHref(course.id, exam.id)}
                        className="group grid grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 py-3 outline-none hover:bg-accent/40 focus-visible:bg-accent/50 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto_minmax(0,14rem)]"
                      >
                        <span className="font-display text-lg text-gold-deep tabular-nums dark:text-gold" aria-hidden="true">
                          {i + 1}
                        </span>
                        <span className="min-w-0 font-medium sm:truncate">
                          {splitTitle(exam.title).name}
                          <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">{exam.maxMarks} marks</span>
                        </span>
                        <span className="col-start-2 flex min-w-0 items-center gap-3 sm:contents">
                          <ProgressMarks stages={stages} />
                          <span
                            className={cn(
                              "min-w-0 text-sm text-muted-foreground sm:truncate sm:text-right",
                              next?.key === "review" && "text-redpen",
                            )}
                          >
                            {next ? nextActionLabel(next, copies) : "Results out"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="mt-5 flex justify-end">
              <Link
                href={href}
                className="group inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                Open course
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
