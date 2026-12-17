import type { Metadata } from "next";
import Link from "next/link";

import { StudentExamRow } from "@/components/student/exam-row";
import { JoinForm } from "@/components/student/join-form";
import { TERM_LABEL, yearLabel } from "@/lib/exam-progress";
import { loadStudentDesk, studentCourseHref } from "@/lib/student-desk";
import { splitTitle } from "@/lib/teacher-desk";

export const metadata: Metadata = { title: "Your courses" };

export default async function StudentHome() {
  const { courses } = await loadStudentDesk();

  return (
    <main id="main" className="mx-auto max-w-5xl px-5 pt-12 pb-24 sm:px-8 lg:pt-16">
      <div className="flex flex-wrap items-end justify-between gap-8">
        <div>
          <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase animate-rise">Student desk</p>
          <h1 className="mt-3 font-display text-[clamp(2.6rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.015em] animate-rise" style={{ animationDelay: "0.06s" }}>
            <span className="relative inline-block">
              Your courses
              <span aria-hidden="true" className="streak absolute -bottom-1 left-0 h-[0.12em] w-full animate-sweep" style={{ animationDelay: "0.7s" }} />
            </span>
          </h1>
          <p className="mt-3 max-w-xl text-lg leading-relaxed text-foreground/75 animate-rise" style={{ animationDelay: "0.12s" }}>
            Hand in your answer copy for each exam, then see every mark with the words from your answer that earned it.
          </p>
        </div>
        <div className="animate-rise" style={{ animationDelay: "0.18s" }}>
          <JoinForm joined={courses.map((c) => ({ code: c.course.code, joinCode: c.course.joinCode }))} />
        </div>
      </div>

      <section aria-label="Courses" className="mt-14 grid gap-10">
        {courses.length === 0 ? (
          <p className="ruled border border-border px-5 py-14 text-center font-hand text-2xl text-foreground/60 [--margin:2.5rem]">Join a course with its code to get started.</p>
        ) : (
          courses.map((c, i) => {
            const { name, note } = splitTitle(c.course.title);
            return (
              <article key={c.course.id} aria-labelledby={`c-${c.course.id}`} className="margin-rule border border-border bg-card py-6 pr-5 pl-14 shadow-[0_22px_44px_-30px_oklch(0.3_0.05_60/0.55)] animate-rise [--margin:2.5rem] sm:pr-8 sm:pl-20 sm:[--margin:3.5rem]" style={{ animationDelay: `${0.25 + i * 0.1}s` }}>
                <p className="font-mono text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">
                  <span translate="no">{c.course.code}</span> · {TERM_LABEL[c.course.term]} {yearLabel(c.course.academicYear)}
                  {c.course.section ? ` · Section ${c.course.section}` : ""}
                </p>
                <h2 id={`c-${c.course.id}`} className="mt-1.5 font-display text-3xl">
                  <Link href={studentCourseHref(c.course.id)} className="outline-none hover:underline hover:decoration-gold hover:decoration-2 hover:underline-offset-[6px] focus-visible:underline">
                    {name}
                  </Link>
                </h2>
                {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
                <ul className="mt-4 border-t border-border">
                  {c.exams.map((e) => (
                    <StudentExamRow key={e.exam.id} e={e} />
                  ))}
                </ul>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
