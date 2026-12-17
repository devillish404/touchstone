import type { CopyStatus, Exam } from "@touchstone/shared";
import { Badge } from "@touchstone/ui/components/badge";
import { ChevronLeft } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

/** Page frame shared by every screen: width, back link, heading, actions. */
export function PageShell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10">{children}</div>;
}

export function PageHeader({
  title,
  description,
  back,
  eyebrow,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: Route; label: string };
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      {back ? (
        <Link
          href={back.href}
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          {eyebrow ? <div className="flex flex-wrap items-center gap-1.5">{eyebrow}</div> : null}
          <h1 className="cn-font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h1>
          {description ? <p className="max-w-2xl text-muted-foreground text-pretty">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

const subjectLabel: Record<Exam["subject"], string> = { science: "Science", maths: "Maths", hindi: "Hindi" };
const languageLabel: Record<Exam["language"], string> = { en: "English", hi: "Hindi" };

export function ExamBadges({ exam }: { exam: Exam }) {
  return (
    <>
      <Badge variant="secondary">Class {exam.classLevel}</Badge>
      <Badge variant="secondary">{subjectLabel[exam.subject]}</Badge>
      <Badge variant="secondary">{languageLabel[exam.language]}</Badge>
    </>
  );
}

const copyStatus: Record<CopyStatus, { label: string; variant: "outline" | "flag" | "full" | "none" | "secondary" }> = {
  uploaded: { label: "Uploaded", variant: "outline" },
  reading: { label: "Reading handwriting", variant: "secondary" },
  marking: { label: "Marking", variant: "secondary" },
  needs_review: { label: "Needs your check", variant: "flag" },
  marked: { label: "Marked", variant: "full" },
  failed: { label: "Failed", variant: "none" },
};

export function CopyStatusBadge({ status }: { status: CopyStatus }) {
  const s = copyStatus[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}
