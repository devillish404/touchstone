import { cn } from "@touchstone/ui/lib/utils";
import { ArrowRight, Upload } from "lucide-react";
import Link from "next/link";

import { marksLabel } from "@/lib/copy-status";
import { EXAM_KIND_LABEL } from "@/lib/exam-progress";
import { studentCopyHref, studentStatus, studentUploadHref, type StudentExam } from "@/lib/student-desk";
import { splitTitle } from "@/lib/teacher-desk";

const action = "inline-flex h-9 items-center gap-1.5 px-3 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60";

/** One exam from the student's side: what it is, where their copy stands, and the one thing they can do. */
export function StudentExamRow({ e }: { e: StudentExam }) {
  const st = studentStatus(e);
  const { name } = splitTitle(e.exam.title);
  const released = e.exam.resultsReleased && e.copy?.total !== undefined;
  const canUpload = !e.copy || e.copy.copy.status === "failed";

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-dashed border-border py-4 last:border-solid">
      <div className="min-w-0">
        <p className="font-mono text-[0.6rem] tracking-[0.14em] text-muted-foreground uppercase">
          {EXAM_KIND_LABEL[e.exam.kind]} · {marksLabel(e.exam.maxMarks)} marks
        </p>
        <p className="mt-0.5 text-[1.05rem] font-semibold">{name}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className={cn("border px-1.5 py-0.5 font-mono text-[0.58rem] tracking-[0.12em] uppercase", st.tone)}>{st.label}</span>
          {e.copy ? (
            <span translate="no" className="font-mono text-xs">
              {e.copy.copy.label}
            </span>
          ) : null}
          {e.copy?.copy.status === "failed" ? <span className="text-redpen">Your PDF couldn&rsquo;t be read.</span> : null}
        </p>
      </div>
      <div className="text-right">
        {released ? (
          <Link href={studentCopyHref(e.copy!.copy.id)} className={cn(action, "bg-primary font-medium text-primary-foreground hover:bg-primary/85")}>
            <span className="font-hand text-lg leading-none tabular-nums">
              {marksLabel(e.copy!.total!)}/{marksLabel(e.copy!.maxTotal ?? e.exam.maxMarks)}
            </span>
            See your marks
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : canUpload ? (
          <Link href={studentUploadHref(e.exam.id)} className={cn(action, "border border-border hover:bg-muted")}>
            <Upload className="size-4" aria-hidden="true" />
            {e.copy ? "Upload again" : "Upload your copy"}
          </Link>
        ) : (
          <Link href={studentCopyHref(e.copy!.copy.id)} className={cn(action, "text-foreground/75 hover:bg-muted hover:text-foreground")}>
            View
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>
    </li>
  );
}
