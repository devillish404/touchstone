import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHead } from "@/components/teacher/page-head";
import { TeacherMarksForm } from "@/components/teacher/teacher-marks-form";
import { marksLabel } from "@/lib/copy-status";
import { data } from "@/lib/data";
import { examHref, loadExam, splitTitle } from "@/lib/teacher-desk";

type Props = PageProps<"/instructor/courses/[courseId]/exams/[examId]/agreement">;

export const metadata: Metadata = { title: "Agreement with you" };

const pct = (f: number) => `${Math.round(f * 100)}%`;
const eyebrow = "font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase";

export default async function AgreementPage({ params }: Props) {
  const { courseId, examId } = await params;
  const found = await loadExam(courseId, examId);
  if (!found) notFound();
  const { course, exam, rubric, copies } = found;
  const report = await data.getAgreement(exam.id);
  const name = splitTitle(exam.title).name;
  const marked = copies.filter((c) => c.total !== undefined).map((c) => ({ id: c.copy.id, label: c.copy.label }));

  const tiles = report
    ? [
        { value: pct(report.overall.exact), label: "exactly the same mark", hint: "Question by question." },
        { value: pct(report.overall.withinOne), label: "within one mark", hint: "Off by 1 or less." },
        { value: marksLabel(Math.round(report.overall.meanAbsDiff * 100) / 100), label: "marks apart on average", hint: "Mean difference per question." },
      ]
    : [];

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{ href: examHref(course.id, exam.id), label: name }}
        eyebrow={
          <>
            {name}
            {report ? ` · ${report.copies} ${report.split === "test" ? "test copies" : "copies"} · Rubric v${report.rubricVersion}` : ""}
          </>
        }
        title="Agreement with you"
        lede={`How close Touchstone's marks come to the marks you gave on paper. Only the test copies count, chosen before marking, so the number isn't tuned to look good.${data.mode === "fixture" ? " Synthetic in the demo." : ""}`}
      />

      {report && report.overall.pairs > 0 ? (
        <>
          <section aria-labelledby="overall-heading" className="mt-12 animate-rise" style={{ animationDelay: "0.2s" }}>
            <h2 id="overall-heading" className="sr-only">
              Overall
            </h2>
            <ul className="grid border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-border">
              {tiles.map((t) => (
                <li key={t.label} className="border-b border-border px-1 py-6 last:border-b-0 sm:border-b-0 sm:px-6">
                  <p className="flex items-baseline gap-3">
                    <span className="font-display text-5xl leading-none tabular-nums">{t.value}</span>
                    <span className="text-[0.95rem] leading-snug font-medium">{t.label}</span>
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">{t.hint}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">
              {report.overall.pairs} question marks compared across {report.copies} copies ({report.split === "test" ? "test set" : "all copies, no test set yet"}).
            </p>
          </section>

          <section aria-labelledby="perq-heading" className="mt-14 animate-rise" style={{ animationDelay: "0.28s" }}>
            <h2 id="perq-heading" className="font-display text-2xl">
              By question
            </h2>
            <table className="mt-5 w-full text-left text-sm">
              <thead>
                <tr className={`border-b border-border ${eyebrow}`}>
                  <th scope="col" className="py-2 font-normal">
                    Question
                  </th>
                  <th scope="col" className="py-2 text-right font-normal">
                    Compared
                  </th>
                  <th scope="col" className="py-2 text-right font-normal">
                    Same mark
                  </th>
                  <th scope="col" className="hidden py-2 text-right font-normal sm:table-cell">
                    Within 1
                  </th>
                  <th scope="col" className="py-2 text-right font-normal">
                    Avg. apart
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.perQuestion.map((r) => {
                  const q = rubric?.questions.find((x) => x.id === r.questionId);
                  return (
                    <tr key={r.questionId} className="border-b border-dashed border-border">
                      <th scope="row" className="py-3 font-normal">
                        <span className="font-mono font-semibold">Q{q?.number ?? r.questionId}</span>
                        {q ? <span className="ml-2 text-muted-foreground">{q.topic}</span> : null}
                      </th>
                      <td className="py-3 text-right tabular-nums">{r.pairs}</td>
                      <td className="py-3 text-right font-semibold tabular-nums">{pct(r.exact)}</td>
                      <td className="hidden py-3 text-right tabular-nums sm:table-cell">{pct(r.withinOne)}</td>
                      <td className="py-3 text-right tabular-nums">{marksLabel(Math.round(r.meanAbsDiff * 100) / 100)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {report.perQuestion.some((r) => r.pairs < 3) ? (
              <p className="mt-3 text-sm text-muted-foreground">Questions with fewer than 3 marks compared say little on their own.</p>
            ) : null}
          </section>
        </>
      ) : (
        <p className="ruled mt-12 border border-border px-5 py-14 text-center font-hand text-2xl text-foreground/60 [--margin:2.5rem]">
          Type in your paper marks for a few copies to see how close Touchstone comes.
        </p>
      )}

      {rubric && marked.length > 0 ? (
        <section aria-labelledby="enter-heading" className="mt-14 animate-rise" style={{ animationDelay: "0.34s" }}>
          <h2 id="enter-heading" className="font-display text-2xl">
            Add your paper marks
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Mark a copy on paper first, without looking at Touchstone&rsquo;s marks, then type yours in here.
          </p>
          <div className="margin-rule mt-5 max-w-3xl border border-border bg-card py-6 pr-5 pl-12 [--margin:2.25rem] sm:pl-16">
            <TeacherMarksForm copies={marked} questions={rubric.questions.map((q) => ({ id: q.id, number: q.number, maxMarks: q.maxMarks }))} />
          </div>
        </section>
      ) : null}
    </main>
  );
}
