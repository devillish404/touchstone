import type { Route } from "next";
import Link from "next/link";

import { CountUp } from "@/components/teacher/count-up";
import { deskCounts, type ExamRow } from "@/lib/teacher-desk";

/** Three counts across the top of an instructor screen: what's waiting, what's read, what's out. */
export function DeskStrip({ exams, flaggedHref, delay = 0.22 }: { exams: ExamRow[]; flaggedHref?: Route; delay?: number }) {
  const c = deskCounts(exams);
  const tiles = [
    {
      value: c.flagged,
      label: c.flagged === 1 ? "mark is waiting for you" : "marks are waiting for you",
      hint: "Flagged by code: the model was unsure, or the evidence needs a person.",
      href: c.flagged > 0 ? flaggedHref : undefined,
      tone: "text-redpen",
    },
    {
      value: c.read,
      label: `of ${c.copies} ${c.copies === 1 ? "copy" : "copies"} read and marked`,
      hint: "Each step marked against your locked rubric.",
      tone: "text-ink",
    },
    {
      value: c.released,
      label: `of ${c.exams} ${c.exams === 1 ? "exam" : "exams"} released to students`,
      hint: "Students see results only after you release them.",
      tone: "text-foreground",
    },
  ];

  return (
    <section aria-labelledby="desk-heading" className="animate-rise" style={{ animationDelay: `${delay}s` }}>
      <h2 id="desk-heading" className="sr-only">
        On your desk
      </h2>
      <ul className="grid border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-border">
        {tiles.map((t, i) => {
          const body = (
            <>
              <div className="flex items-baseline gap-3">
                <CountUp value={t.value} delay={500 + i * 150} className={`font-display text-5xl leading-none tabular-nums ${t.tone}`} />
                <p className="text-[0.95rem] leading-snug font-medium">{t.label}</p>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{t.hint}</p>
            </>
          );
          return (
            <li key={t.label} className="border-b border-border last:border-b-0 sm:border-b-0">
              {t.href ? (
                <Link href={t.href} className="block h-full px-1 py-6 outline-none transition-colors hover:bg-accent/40 focus-visible:bg-accent/50 sm:px-6">
                  {body}
                </Link>
              ) : (
                <div className="px-1 py-6 sm:px-6">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
