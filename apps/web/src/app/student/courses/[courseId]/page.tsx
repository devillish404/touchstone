import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { StudentExamRow } from "@/components/student/exam-row";
import { PageHead } from "@/components/teacher/page-head";
import { TERM_LABEL, yearLabel } from "@/lib/exam-progress";
import { loadStudentCourse } from "@/lib/student-desk";
import { splitTitle } from "@/lib/teacher-desk";

type Props = PageProps<"/student/courses/[courseId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await loadStudentCourse((await params).courseId);
  return { title: c ? splitTitle(c.course.title).name : "Course" };
}

export default async function StudentCoursePage({ params }: Props) {
  const c = await loadStudentCourse((await params).courseId);
  if (!c) notFound();
  const { name, note } = splitTitle(c.course.title);

  return (
    <main id="main" className="mx-auto max-w-5xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{ href: "/student", label: "Your courses" }}
        eyebrow={
          <>
            <span translate="no">{c.course.code}</span> · {TERM_LABEL[c.course.term]} {yearLabel(c.course.academicYear)}
            {c.course.section ? ` · Section ${c.course.section}` : ""}
          </>
        }
        title={name}
        lede={
          <>
            {c.exams.length} {c.exams.length === 1 ? "exam" : "exams"}
            {c.course.department ? ` · ${c.course.department}` : ""}
            {note ? <span className="text-muted-foreground"> · {note}</span> : null}
          </>
        }
      />
      <section aria-label="Exams" className="mt-12 animate-rise" style={{ animationDelay: "0.2s" }}>
        {c.exams.length === 0 ? (
          <p className="ruled border border-border px-5 py-14 text-center font-hand text-2xl text-foreground/60 [--margin:2.5rem]">No exams in this course yet.</p>
        ) : (
          <ul className="border-t border-border">
            {c.exams.map((e) => (
              <StudentExamRow key={e.exam.id} e={e} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
