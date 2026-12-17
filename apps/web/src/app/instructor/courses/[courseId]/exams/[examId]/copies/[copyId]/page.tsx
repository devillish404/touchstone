import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ReviewDesk } from "@/components/review/review-desk";
import { PageHead } from "@/components/teacher/page-head";
import { COPY_STATUS, marksLabel } from "@/lib/copy-status";
import { data } from "@/lib/data";
import { copyHref, examHref, loadExam, splitTitle } from "@/lib/teacher-desk";

type Props = PageProps<"/instructor/courses/[courseId]/exams/[examId]/copies/[copyId]">;

async function load({ params }: Props) {
  const { courseId, examId, copyId } = await params;
  const found = await loadExam(courseId, examId);
  const row = found?.copies.find((c) => c.copy.id === copyId);
  if (!found || !row) return undefined;
  return { ...found, row, detail: await data.getCopy(copyId) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await load(props);
  return { title: found ? `${found.row.copy.label} · ${splitTitle(found.exam.title).name}` : "Copy" };
}

export default async function ReviewPage(props: Props) {
  const found = await load(props);
  if (!found) notFound();
  const { course, exam, rubric, copies, row, detail } = found;

  const at = copies.findIndex((c) => c.copy.id === row.copy.id);
  const prev = copies[at - 1];
  const next = copies[at + 1];
  const status = COPY_STATUS[row.copy.status];
  const result = detail?.result;

  const nav = (c: (typeof copies)[number] | undefined, dir: "prev" | "next") =>
    c ? (
      <Link
        href={copyHref(course.id, exam.id, c.copy.id)}
        className="inline-flex h-9 items-center gap-1.5 border border-border px-3 text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        {dir === "prev" ? <ArrowLeft className="size-4" aria-hidden="true" /> : null}
        <span className="sr-only">{dir === "prev" ? "Previous: " : "Next: "}</span>
        <span translate="no" className="font-mono text-xs">
          {c.copy.label}
        </span>
        {dir === "next" ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
      </Link>
    ) : null;

  return (
    <main id="main" className="mx-auto max-w-7xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{ href: examHref(course.id, exam.id), label: splitTitle(exam.title).name }}
        eyebrow={
          <>
            {splitTitle(exam.title).name}
            {result ? ` · Rubric v${result.rubricVersion}` : ""} · {row.copy.pages.length} {row.copy.pages.length === 1 ? "page" : "pages"}
          </>
        }
        title={<span translate="no">{row.copy.label}</span>}
        actions={
          <>
            <div className="mr-2 text-right">
              <p className="font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase">Total · added by code</p>
              <p className="mt-1 tabular-nums">
                {result ? (
                  <>
                    <span className="font-display text-5xl leading-none">{marksLabel(result.total)}</span>
                    <span className="text-xl text-muted-foreground"> / {marksLabel(result.maxTotal)}</span>
                  </>
                ) : (
                  <span className="text-xl text-muted-foreground">Not marked yet</span>
                )}
              </p>
              <p className={`mt-1 text-sm ${row.copy.status === "needs_review" || row.copy.status === "failed" ? "text-redpen" : "text-muted-foreground"}`}>{status.label}</p>
            </div>
            <nav aria-label="Other copies" className="flex gap-2">
              {nav(prev, "prev")}
              {nav(next, "next")}
            </nav>
          </>
        }
      />

      <div className="mt-12">
        {detail?.result && rubric ? (
          <ReviewDesk detail={detail} rubric={rubric} />
        ) : (
          <div className="ruled border border-border px-5 py-14 text-center [--margin:2.5rem] sm:[--margin:4rem]">
            <p className="font-hand text-2xl text-redpen">
              {row.copy.status === "failed"
                ? "This copy failed before it was marked."
                : ["uploaded", "reading", "marking"].includes(row.copy.status)
                  ? "This copy is still being read and marked."
                  : data.mode === "fixture"
                    ? "Only Copy 07 has its full marking recorded in the demo."
                    : "This copy has no marks yet."}
            </p>
            <p className="mx-auto mt-3 max-w-lg text-sm text-muted-foreground">
              {row.copy.failReason ??
                (row.total !== undefined && data.mode === "fixture"
                  ? `The class list has this copy at ${marksLabel(row.total)} / ${marksLabel(row.maxTotal ?? 0)}. Its step-by-step marks are synthetic and not recorded.`
                  : status.hint)}
            </p>
            {copies.some((c) => c.copy.id === "copy-07") && row.copy.id !== "copy-07" ? (
              <Link href={copyHref(course.id, exam.id, "copy-07")} className="mt-6 inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60">
                Open Copy 07
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}
