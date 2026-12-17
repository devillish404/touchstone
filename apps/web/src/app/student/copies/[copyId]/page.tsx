import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StudentReport } from "@/components/student/report";
import { PageHead } from "@/components/teacher/page-head";
import { marksLabel } from "@/lib/copy-status";
import { data } from "@/lib/data";
import { loadStudentDesk, studentCopyHref, studentCourseHref, studentStatus, studentUploadHref } from "@/lib/student-desk";
import { splitTitle } from "@/lib/teacher-desk";

type Props = PageProps<"/student/copies/[copyId]">;

async function load({ params }: Props) {
  const { copyId } = await params;
  for (const c of (await loadStudentDesk()).courses) {
    const e = c.exams.find((x) => x.copy?.copy.id === copyId);
    if (e) return { course: c.course, ...e, copy: e.copy! };
  }
  return undefined;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await load(props);
  return { title: found ? `Your marks · ${splitTitle(found.exam.title).name}` : "Your copy" };
}

export default async function StudentCopyPage(props: Props) {
  const found = await load(props);
  if (!found) notFound();
  const { course, exam, copy } = found;
  const preview = data.mode === "fixture" && (await props.searchParams).preview === "1";
  // Students see results only after release. The API enforces it; the demo can preview.
  const detail = exam.resultsReleased || preview ? await data.getCopy(copy.copy.id) : undefined;
  const result = detail?.result;
  const name = splitTitle(exam.title).name;

  return (
    <main id="main" className="mx-auto max-w-7xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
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
            {name} · <span translate="no">{copy.copy.label}</span>
          </>
        }
        title={result ? "Your marks" : "Your copy"}
        actions={
          result ? (
            <div className="text-right">
              <p className="font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase">Total</p>
              <p className="mt-1 tabular-nums">
                <span className="font-display text-5xl leading-none">{marksLabel(result.total)}</span>
                <span className="text-xl text-muted-foreground"> / {marksLabel(result.maxTotal)}</span>
              </p>
            </div>
          ) : undefined
        }
      />

      {preview && !exam.resultsReleased ? (
        <p className="mt-8 border border-gold-deep/60 bg-highlight/40 px-4 py-2.5 text-sm dark:border-gold/50">
          Demo preview: your instructor hasn&rsquo;t released results yet. This is what you&rsquo;ll see once they do.
        </p>
      ) : null}

      <div className="mt-10">
        {detail && result ? (
          <StudentReport detail={detail} />
        ) : (
          <div className="ruled border border-border px-5 py-14 text-center [--margin:2.5rem] sm:[--margin:4rem]">
            {copy.copy.status === "failed" ? (
              <>
                <p className="font-hand text-2xl text-redpen">Your PDF couldn&rsquo;t be read.</p>
                <Link href={studentUploadHref(exam.id)} className="mt-6 inline-flex h-10 items-center bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60">
                  Upload it again
                </Link>
              </>
            ) : (
              <>
                <p className="font-hand text-2xl text-redpen">{studentStatus(found).label === "Being marked" ? "Your copy is being marked." : "Handed in. Results aren’t out yet."}</p>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                  You&rsquo;ll see every mark here, with the words from your answer that earned it, once your instructor releases results.
                </p>
                {data.mode === "fixture" ? (
                  <Link href={`${studentCopyHref(copy.copy.id)}?preview=1`} className="mt-6 inline-flex h-10 items-center border border-border px-4 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60">
                    Preview a released report (demo)
                  </Link>
                ) : null}
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
