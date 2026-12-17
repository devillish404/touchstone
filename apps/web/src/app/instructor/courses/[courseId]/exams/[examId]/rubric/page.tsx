import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AutoRefresh } from "@/components/auto-refresh";
import { DraftRubricButton } from "@/components/teacher/draft-rubric-button";
import { PageHead } from "@/components/teacher/page-head";
import { RubricEditor } from "@/components/teacher/rubric-editor";
import { marksLabel } from "@/lib/copy-status";
import { examHref, loadExam, splitTitle } from "@/lib/teacher-desk";

type Props = PageProps<"/instructor/courses/[courseId]/exams/[examId]/rubric">;

export const metadata: Metadata = { title: "Rubric" };

export default async function RubricPage({ params }: Props) {
  const { courseId, examId } = await params;
  const found = await loadExam(courseId, examId);
  if (!found) notFound();
  const { course, exam, rubric } = found;
  const name = splitTitle(exam.title).name;

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{ href: examHref(course.id, exam.id), label: name }}
        eyebrow={
          <>
            {name} · {marksLabel(exam.maxMarks)} marks
          </>
        }
        title="Rubric"
        lede="What earns each mark, step by step. The AI drafts it from the question paper; you check it and lock it. Every copy is marked against the locked version."
      />

      <div className="mt-10 animate-rise" style={{ animationDelay: "0.2s" }}>
        {rubric && (rubric.status === "draft" || rubric.status === "locked") ? (
          <RubricEditor rubric={rubric} examMaxMarks={exam.maxMarks} />
        ) : (
          <div className="ruled border border-border px-5 py-14 text-center [--margin:2.5rem] sm:[--margin:4rem]">
            {!exam.questionPaperKey ? (
              <>
                <p className="font-hand text-2xl text-redpen">Upload the question paper first.</p>
                <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">The AI drafts the rubric from it, and follows your marking scheme if you add one.</p>
                <Link href={examHref(course.id, exam.id)} className="mt-6 inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60">
                  Go to the papers
                </Link>
              </>
            ) : rubric?.status === "drafting" ? (
              <>
                <p className="font-hand text-2xl text-ink">The AI is drafting the rubric…</p>
                <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">This page updates by itself. A long paper can take a few minutes.</p>
                <AutoRefresh />
              </>
            ) : (
              <>
                <p className="font-hand text-2xl text-redpen">{rubric?.status === "failed" ? "Drafting failed." : "No rubric yet."}</p>
                <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">
                  {rubric?.failReason ?? "The AI reads the question paper and suggests the steps that earn marks. You edit them, then lock."}
                </p>
                <div className="mt-6">
                  <DraftRubricButton examId={exam.id} retry={rubric?.status === "failed"} />
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
