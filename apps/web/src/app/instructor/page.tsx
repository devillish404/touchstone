import type { Metadata } from "next";

import { CourseSheet } from "@/components/teacher/course-sheet";
import { DeskStrip } from "@/components/teacher/desk-strip";
import { NewItemButton } from "@/components/teacher/new-item-button";
import { courseHref, deskCounts, examHref, loadTeacherDesk } from "@/lib/teacher-desk";

export const metadata: Metadata = { title: "Your courses" };

export default async function TeacherHome() {
  const courses = await loadTeacherDesk();
  const allExams = courses.flatMap((c) => c.exams);
  const flaggedIn = courses.find((c) => deskCounts(c.exams).flagged > 0);
  const flaggedExam = flaggedIn ? deskCounts(flaggedIn.exams).firstFlagged : undefined;

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-12 pb-24 sm:px-8 lg:pt-16">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase animate-rise">Instructor desk</p>
          <h1 className="mt-3 font-display text-[clamp(2.6rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.015em] animate-rise" style={{ animationDelay: "0.06s" }}>
            Your courses
          </h1>
          <p className="mt-3 max-w-xl text-lg leading-relaxed text-foreground/75 animate-rise" style={{ animationDelay: "0.12s" }}>
            One course for each section you teach. Students join once with its code, and every quiz and exam you add lands there.
          </p>
        </div>
        <div className="animate-rise" style={{ animationDelay: "0.18s" }}>
          <NewItemButton kind="course" href="/instructor/courses/new" />
        </div>
      </div>

      <div className="mt-12">
        <DeskStrip
          exams={allExams}
          flaggedHref={flaggedIn && flaggedExam ? examHref(flaggedIn.course.id, flaggedExam.exam.id) : flaggedIn ? courseHref(flaggedIn.course.id) : undefined}
        />
      </div>

      <section aria-label="Courses" className="mt-14 grid gap-10">
        {courses.map((row, i) => (
          <CourseSheet key={row.course.id} row={row} index={i} />
        ))}
        <div className="animate-rise" style={{ animationDelay: `${0.45 + courses.length * 0.15}s` }}>
          <NewItemButton kind="course" href="/instructor/courses/new" variant="slot" />
        </div>
      </section>
    </main>
  );
}
