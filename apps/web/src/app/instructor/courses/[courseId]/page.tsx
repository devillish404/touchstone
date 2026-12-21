import { presentationsHref } from "@/lib/routes";
import { ArrowLeft, Presentation } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DeskStrip } from "@/components/teacher/desk-strip";
import { ExamSheet } from "@/components/teacher/exam-sheet";
import { JoinCode } from "@/components/teacher/join-code";
import { NewItemButton } from "@/components/teacher/new-item-button";
import { TERM_LABEL, yearLabel } from "@/lib/exam-progress";
import { deskCounts, examHref, loadCourse, newExamHref, splitTitle } from "@/lib/teacher-desk";

export async function generateMetadata({ params }: PageProps<"/instructor/courses/[courseId]">): Promise<Metadata> {
  const row = await loadCourse((await params).courseId);
  return { title: row ? splitTitle(row.course.title).name : "Course" };
}

export default async function CoursePage({ params }: PageProps<"/instructor/courses/[courseId]">) {
  const { courseId } = await params;
  const row = await loadCourse(courseId);
  if (!row) notFound();

  const { course, exams, students } = row;
  const { name, note } = splitTitle(course.title);
  const flagged = deskCounts(exams).firstFlagged;

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <nav aria-label="Breadcrumb" className="animate-fade">
        <Link href="/instructor" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Your courses
        </Link>
      </nav>

      <header className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase animate-rise">
            <span translate="no">{course.code}</span> · {TERM_LABEL[course.term]} · {yearLabel(course.academicYear)}
            {course.section ? ` · Section ${course.section}` : ""}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.015em] text-balance animate-rise" style={{ animationDelay: "0.06s" }}>
            {name}
          </h1>
          <p className="mt-3 text-lg text-foreground/75 animate-rise" style={{ animationDelay: "0.12s" }}>
            {exams.length} {exams.length === 1 ? "exam" : "exams"} · {students} {students === 1 ? "student" : "students"} joined
            {course.department ? <> · {course.department}</> : null}
            {note ? <span className="text-muted-foreground"> · {note}</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-6 animate-rise" style={{ animationDelay: "0.18s" }}>
          <JoinCode code={course.joinCode} size="lg" />
          <Link href={presentationsHref(course.id)} className="inline-flex h-10 items-center gap-2 border border-border bg-card px-4 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
            <Presentation className="size-4" aria-hidden="true" /> Presentations
          </Link>
          <NewItemButton kind="exam" href={newExamHref(course.id)} />
        </div>
      </header>

      <div className="mt-12">
        <DeskStrip exams={exams} flaggedHref={flagged ? examHref(course.id, flagged.exam.id) : undefined} />
      </div>

      <section aria-label="Exams" className="mt-14 grid gap-10">
        {exams.map((r, i) => (
          <ExamSheet key={r.exam.id} exam={r.exam} rubric={r.rubric} copies={r.copies} courseId={course.id} position={i + 1} index={i} />
        ))}
        <div className="animate-rise" style={{ animationDelay: `${0.45 + exams.length * 0.15}s` }}>
          <NewItemButton kind="exam" href={newExamHref(course.id)} variant="slot" />
        </div>
      </section>
    </main>
  );
}
