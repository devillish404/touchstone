import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CopiesList } from "@/components/teacher/copies-list";
import { PaperUpload } from "@/components/teacher/paper-upload";
import { ReleaseButton } from "@/components/teacher/release-button";
import { ProgressMarks } from "@/components/teacher/progress-marks";
import { COPY_GROUPS, groupCounts, type CopyGroup } from "@/lib/copy-status";
import { EXAM_KIND_LABEL, examStages, nextActionLabel, nextStage } from "@/lib/exam-progress";
import { courseHref, examPageHref, loadExam, splitTitle } from "@/lib/teacher-desk";

type Props = PageProps<"/instructor/courses/[courseId]/exams/[examId]">;

async function loadFromParams({ params }: Props) {
  const { courseId, examId } = await params;
  return loadExam(courseId, examId);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await loadFromParams(props);
  return { title: found ? splitTitle(found.exam.title).name : "Exam" };
}

const RUBRIC_LINE = {
  drafting: "AI is drafting it from the question paper.",
  draft: "Drafted. Check it, then lock it before marking starts.",
  locked: "Locked. Every copy is marked against this version.",
  failed: "Drafting failed. Try again.",
} as const;

export default async function ExamPage(props: Props) {
  const found = await loadFromParams(props);
  if (!found) notFound();
  const show = (await props.searchParams).show;
  const initialGroup = COPY_GROUPS.find((g) => g.key === show)?.key as CopyGroup | "all" | undefined;

  const { course, exam, rubric, copies } = found;
  const { name, note } = splitTitle(exam.title);
  const courseName = splitTitle(course.title).name;
  const stages = examStages(exam, rubric, copies);
  const next = nextStage(stages);
  const counts = groupCounts(copies);
  const flagged = copies.reduce((n, c) => n + (c.flaggedCount ?? 0), 0);

  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <nav aria-label="Breadcrumb" className="animate-fade">
        <Link href={courseHref(course.id)} className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span translate="no">{course.code}</span> {courseName}
        </Link>
      </nav>

      <header className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase animate-rise">
            {EXAM_KIND_LABEL[exam.kind]} · {exam.maxMarks} marks
            {note ? <> · {note}</> : null}
          </p>
          <h1 className="mt-3 font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.015em] text-balance animate-rise" style={{ animationDelay: "0.06s" }}>
            <span className="relative inline-block">
              {name}
              <span aria-hidden="true" className="streak absolute -bottom-1 left-0 h-[0.12em] w-full animate-sweep" style={{ animationDelay: "0.7s" }} />
            </span>
          </h1>
        </div>
        <div className="animate-rise lg:text-right" style={{ animationDelay: "0.12s" }}>
          <ProgressMarks stages={stages} />
          <p className="mt-2 text-[0.95rem]">
            {next ? (
              <>
                <span className="font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase">Next · </span>
                {nextActionLabel(next, copies)}
              </>
            ) : (
              <span className="font-hand text-xl text-redpen">All done. Results are out.</span>
            )}
          </p>
        </div>
      </header>

      <div className="mt-8 flex flex-wrap items-start justify-between gap-4 border-y border-border py-3 animate-rise" style={{ animationDelay: "0.16s" }}>
        <nav aria-label="This exam" className="flex flex-wrap gap-x-1 gap-y-1">
          {(
            [
              ["rubric", "Rubric"],
              ["heatmap", "Class heatmap"],
              ["agreement", "Agreement with you"],
            ] as const
          ).map(([page, label]) => (
            <Link
              key={page}
              href={examPageHref(course.id, exam.id, page)}
              className="inline-flex h-10 items-center px-3 text-sm underline-offset-[6px] outline-none hover:bg-muted hover:underline hover:decoration-gold hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              {label}
            </Link>
          ))}
        </nav>
        <ReleaseButton examId={exam.id} released={exam.resultsReleased} waiting={flagged} />
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-14">
        <section aria-labelledby="papers-heading" className="animate-rise" style={{ animationDelay: "0.2s" }}>
          <h2 id="papers-heading" className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase">
            Papers
          </h2>
          <div className="mt-3 grid gap-3">
            <PaperUpload
              examId={exam.id}
              purpose="question_paper"
              title="Question paper"
              hint="The AI drafts the rubric from it."
              storedKey={exam.questionPaperKey}
            />
            <PaperUpload
              examId={exam.id}
              purpose="marking_scheme"
              title="Marking scheme"
              hint="If you have one, the draft rubric follows it."
              storedKey={exam.markingSchemeKey}
              optional
            />
            <div className="margin-rule border border-border bg-card py-4 pr-4 pl-12 [--margin:2.25rem]">
              <p className="text-[0.95rem] font-semibold">
                Rubric
                {rubric ? (
                  <span className="ml-2 font-mono text-[0.6rem] font-normal tracking-[0.14em] text-muted-foreground uppercase">
                    v{rubric.version} · {rubric.questions.length} {rubric.questions.length === 1 ? "question" : "questions"}
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {rubric ? RUBRIC_LINE[rubric.status] : exam.questionPaperKey ? "Not drafted yet." : "Upload the question paper first."}
              </p>
              {rubric?.status === "locked" ? (
                <p className="mt-2 -rotate-1 font-hand text-lg leading-none text-redpen">Locked by you</p>
              ) : null}
              <Link href={examPageHref(course.id, exam.id, "rubric")} className="mt-3 inline-block text-sm underline underline-offset-4 hover:decoration-gold hover:decoration-2">
                {rubric ? "Open the rubric" : "Go to the rubric"}
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="copies-heading" className="min-w-0 animate-rise" style={{ animationDelay: "0.28s" }}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="copies-heading" className="font-display text-3xl">
              Copies
            </h2>
            <p className={copies.length === 0 ? "hidden" : "text-sm text-muted-foreground"}>
              {copies.length} {copies.length === 1 ? "copy" : "copies"} · {counts.marked} marked
              {flagged > 0 ? (
                <>
                  {" "}
                  · <span className="text-redpen">{flagged === 1 ? "1 mark waits" : `${flagged} marks wait`} for you</span>
                </>
              ) : null}
            </p>
          </div>
          <div className="mt-5">
            <CopiesList copies={copies} ownerId={exam.ownerId} joinCode={course.joinCode} courseId={course.id} initialGroup={initialGroup} />
          </div>
        </section>
      </div>
    </main>
  );
}
