import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHead } from "@/components/teacher/page-head";
import { marksLabel } from "@/lib/copy-status";
import { data } from "@/lib/data";
import { MISTAKE_LABEL, STEP_KIND_LABEL } from "@/lib/review-labels";
import { examHref, loadExam, splitTitle } from "@/lib/teacher-desk";

type Props = PageProps<"/instructor/courses/[courseId]/exams/[examId]/heatmap">;

export const metadata: Metadata = { title: "Class heatmap" };

const pct = (f: number) => `${Math.round(f * 100)}%`;
const eyebrow = "font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase";

/** One hue, light to dark: the more of a step the class lost, the deeper the red pen. Capped so text stays readable. */
const tint = (lost: number) => ({ backgroundColor: `color-mix(in oklch, var(--redpen) ${Math.round(lost * 55)}%, var(--card))` });

export default async function HeatmapPage({ params }: Props) {
  const { courseId, examId } = await params;
  const found = await loadExam(courseId, examId);
  if (!found) notFound();
  const { course, exam, rubric } = found;
  const heatmap = await data.getHeatmap(exam.id);
  const name = splitTitle(exam.title).name;
  const at = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{ href: examHref(course.id, exam.id), label: name }}
        eyebrow={
          <>
            {name}
            {heatmap ? ` · ${heatmap.copies} marked copies · Rubric v${heatmap.rubricVersion}` : ""}
          </>
        }
        title="Where the class lost marks"
        lede={`Every step of the rubric, shaded by the share of its marks the class lost. Worked out by code from the marked copies${data.mode === "fixture" ? "; synthetic in the demo" : ""}.`}
      />

      {!heatmap || !rubric ? (
        <p className="ruled mt-12 border border-border px-5 py-14 text-center font-hand text-2xl text-foreground/60 [--margin:2.5rem]">
          The heatmap appears once copies are marked.
        </p>
      ) : (
        <>
          <section aria-labelledby="steps-heading" className="mt-12 animate-rise" style={{ animationDelay: "0.2s" }}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="steps-heading" className="font-display text-3xl">
                Step by step
              </h2>
              <div className="flex items-center gap-2 text-xs text-muted-foreground" aria-hidden="true">
                <span>Kept</span>
                {[0, 0.25, 0.5, 0.75, 1].map((l) => (
                  <span key={l} className="size-4 border border-border" style={tint(l)} />
                ))}
                <span>Lost</span>
              </div>
            </div>
            <table className="mt-5 w-full border-collapse text-left text-sm">
              <caption className="sr-only">Share of marks lost on each step, by question</caption>
              <thead className="sr-only">
                <tr>
                  <th scope="col">Question</th>
                  <th scope="col">Steps</th>
                </tr>
              </thead>
              <tbody>
                {rubric.questions.map((q) => {
                  const cells = heatmap.cells.filter((c) => c.questionId === q.id);
                  return (
                    <tr key={q.id} className="border-t border-border align-top">
                      <th scope="row" className="w-40 py-4 pr-4 font-normal sm:w-56">
                        <span className="font-mono text-sm font-semibold">Q{q.number}</span>
                        <span className="block text-xs text-muted-foreground">{q.topic}</span>
                        <span className="block text-xs text-muted-foreground tabular-nums">
                          {cells[0]?.copies ?? 0} {(cells[0]?.copies ?? 0) === 1 ? "copy" : "copies"}
                        </span>
                      </th>
                      <td className="py-3">
                        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-0.5">
                          {q.steps.map((s) => {
                            const c = cells.find((x) => x.stepId === s.id);
                            return (
                              <li key={s.id} className="flex min-h-24 flex-col justify-between border border-border p-2.5" style={c ? tint(c.lost) : undefined} title={s.description}>
                                <span className="line-clamp-3 text-xs leading-snug">
                                  <span className="font-mono text-[0.55rem] tracking-[0.12em] uppercase">{STEP_KIND_LABEL[s.kind]} · </span>
                                  {s.description}
                                </span>
                                <span className="mt-2 font-semibold tabular-nums">{c && c.copies > 0 ? `${pct(c.lost)} lost` : "No copies"}</span>
                              </li>
                            );
                          })}
                        </ul>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <div className="mt-14 grid gap-12 lg:grid-cols-2">
            <section aria-labelledby="topics-heading" className="animate-rise" style={{ animationDelay: "0.3s" }}>
              <h2 id="topics-heading" className="font-display text-2xl">
                Weak topics
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">Marks lost out of marks on offer, weakest first.</p>
              <ul className="mt-5 grid gap-4">
                {heatmap.weakTopics.map((t) => {
                  const share = t.maxMarks === 0 ? 0 : t.lostMarks / t.maxMarks;
                  return (
                    <li key={t.topic}>
                      <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="font-medium">{t.topic}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {marksLabel(t.lostMarks)} of {marksLabel(t.maxMarks)} lost · {pct(share)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 bg-muted" aria-hidden="true">
                        <div className="h-full bg-redpen" style={{ width: pct(share) }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="mistakes-heading" className="animate-rise" style={{ animationDelay: "0.36s" }}>
              <h2 id="mistakes-heading" className="font-display text-2xl">
                Why marks were lost
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">The AI names a mistake for each step it marked down.</p>
              <table className="mt-5 w-full text-left text-sm">
                <thead>
                  <tr className={`border-b border-border ${eyebrow}`}>
                    <th scope="col" className="py-2 font-normal">
                      Mistake
                    </th>
                    <th scope="col" className="py-2 text-right font-normal">
                      Steps
                    </th>
                    <th scope="col" className="py-2 text-right font-normal">
                      Marks lost
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {heatmap.mistakes.map((m) => (
                    <tr key={m.mistake} className="border-b border-dashed border-border">
                      <th scope="row" className="py-2.5 font-normal text-ink">
                        {MISTAKE_LABEL[m.mistake]}
                      </th>
                      <td className="py-2.5 text-right tabular-nums">{m.steps}</td>
                      <td className="py-2.5 text-right font-semibold tabular-nums">{marksLabel(m.lostMarks)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          <p className="mt-12 text-xs text-muted-foreground">Computed {at.format(new Date(heatmap.computedAt))} from rubric v{heatmap.rubricVersion}.</p>
        </>
      )}
    </main>
  );
}
