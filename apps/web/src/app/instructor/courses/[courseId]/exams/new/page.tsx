import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExamForm } from "@/components/teacher/exam-form";
import { PageHead } from "@/components/teacher/page-head";
import { courseHref, loadCourse, splitTitle } from "@/lib/teacher-desk";

export const metadata: Metadata = { title: "New exam" };

export default async function NewExamPage({ params }: PageProps<"/instructor/courses/[courseId]/exams/new">) {
  const { courseId } = await params;
  const row = await loadCourse(courseId);
  if (!row) notFound();
  const { course } = row;

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{
          href: courseHref(course.id),
          label: (
            <>
              <span translate="no">{course.code}</span> {splitTitle(course.title).name}
            </>
          ),
        }}
        eyebrow={<><span translate="no">{course.code}</span> · Exam {row.exams.length + 1}</>}
        title="New exam"
        lede="A quiz, mid-sem or end-sem in this course. Students who joined with the code see it straight away."
      />
      <section aria-label="Exam details" className="mt-12 max-w-3xl animate-rise" style={{ animationDelay: "0.2s" }}>
        <div className="margin-rule border border-border bg-card py-8 pr-5 pl-12 shadow-[0_22px_44px_-30px_oklch(0.3_0.05_60/0.55)] [--margin:2.25rem] sm:pr-8 sm:pl-20 sm:[--margin:3.5rem]">
          <ExamForm courseId={course.id} />
        </div>
      </section>
    </main>
  );
}
