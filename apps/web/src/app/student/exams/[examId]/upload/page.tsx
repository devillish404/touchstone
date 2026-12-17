import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CopyUpload } from "@/components/student/copy-upload";
import { PageHead } from "@/components/teacher/page-head";
import { marksLabel } from "@/lib/copy-status";
import { EXAM_KIND_LABEL } from "@/lib/exam-progress";
import { loadStudentExam, studentCopyHref, studentCourseHref } from "@/lib/student-desk";
import { splitTitle } from "@/lib/teacher-desk";

export const metadata: Metadata = { title: "Hand in your copy" };

const RULES = [
  "Scan every page in order, as one PDF.",
  "Start after the front page. Your name, roll number and ID stay off Touchstone.",
  "Write in blue or black ink. Keep each page flat and fully in the frame.",
  "Number your answers as the question paper does, like 3(a).",
];

export default async function UploadPage({ params }: PageProps<"/student/exams/[examId]/upload">) {
  const found = await loadStudentExam((await params).examId);
  if (!found) notFound();
  const { course, exam, copy } = found;
  const name = splitTitle(exam.title).name;
  const handedIn = copy && copy.copy.status !== "failed";

  return (
    <main id="main" className="mx-auto max-w-5xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{
          href: studentCourseHref(course.id),
          label: (
            <>
              <span translate="no">{course.code}</span> {splitTitle(course.title).name}
            </>
          ),
        }}
        eyebrow={
          <>
            {EXAM_KIND_LABEL[exam.kind]} · {marksLabel(exam.maxMarks)} marks
          </>
        }
        title={`Hand in ${name}`}
      />

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Your copy" className="animate-rise" style={{ animationDelay: "0.2s" }}>
          {handedIn ? (
            <div className="ruled border border-border px-5 py-12 text-center [--margin:2.5rem] sm:[--margin:4rem]">
              <p className="font-hand text-2xl text-redpen">You&rsquo;ve handed this one in.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                <span translate="no" className="font-mono">
                  {copy.copy.label}
                </span>{" "}
                is with your instructor.
              </p>
              <Link href={studentCopyHref(copy.copy.id)} className="mt-6 inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60">
                View your copy
              </Link>
            </div>
          ) : (
            <>
              {copy?.copy.status === "failed" ? (
                <p className="mb-5 border border-redpen/50 px-4 py-3 text-sm text-redpen">Your last PDF couldn&rsquo;t be read. Scan it again and upload the new one.</p>
              ) : null}
              <CopyUpload examId={exam.id} />
            </>
          )}
        </section>

        <aside aria-labelledby="rules-heading" className="animate-rise" style={{ animationDelay: "0.28s" }}>
          <h2 id="rules-heading" className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase">
            Before you scan
          </h2>
          <ol className="mt-3 grid gap-3">
            {RULES.map((r, i) => (
              <li key={r} className="flex gap-3 text-[0.95rem] leading-snug">
                <span className="font-display text-xl leading-none text-gold-deep tabular-nums dark:text-gold">{i + 1}</span>
                {r}
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </main>
  );
}
