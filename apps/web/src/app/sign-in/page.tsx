import { cn } from "@touchstone/ui/lib/utils";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { Wordmark } from "@/components/logo";
import { ModeToggle } from "@/components/mode-toggle";
import { TouchstoneArt } from "@/components/touchstone-art";
import { data, type User } from "@/lib/data";

export const metadata: Metadata = { title: "Sign in" };

type Desk = {
  user: User;
  href: Route;
  tone: "redpen" | "ink";
  title: string;
  heading: string;
  can: string[];
  facts: { k: string; v: string }[];
};

async function loadDesks(): Promise<Desk[]> {
  const [teacher, student] = await Promise.all([data.me("teacher"), data.me("student")]);
  const [teacherCourses, studentCourses, studentExams, studentCopies] = await Promise.all([
    data.listCourses(teacher),
    data.listCourses(student),
    data.listExams(student),
    data.myCopies(student),
  ]);
  const name = (title?: string) => (title ? title.replace(/\s*\(.*\)$/, "") : "None yet");
  const courseName = (c?: { code: string; title: string }) => (c ? `${c.code} ${name(c.title)}` : "None yet");
  const firstCopy = studentCopies[0];
  const copyExam = studentExams.find((e) => e.id === firstCopy?.copy.examId);

  return [
    {
      user: teacher,
      href: "/instructor",
      tone: "redpen",
      title: "Instructor",
      heading: "I’m an instructor",
      can: ["Run a course for each section you teach", "Lock the rubric, review only flagged marks", "Release results when you’re ready"],
      facts: [
        { k: "Course", v: courseName(teacherCourses[0]?.course) },
        { k: "Join code", v: teacherCourses[0]?.course.joinCode ?? "—" },
      ],
    },
    {
      user: student,
      href: "/student",
      tone: "ink",
      title: "Student",
      heading: "I’m a student",
      can: ["Join your course once with its code", "Upload your answer copy for each exam", "See every mark with its quote"],
      facts: [
        { k: "Course", v: courseName(studentCourses[0]?.course) },
        { k: "Your copy", v: firstCopy ? `${firstCopy.copy.label} · ${name(copyExam?.title)}` : "Not uploaded" },
      ],
    },
  ];
}

const TONE = {
  redpen: { text: "text-redpen", bar: "bg-redpen", hover: "hover:border-redpen/60 focus-visible:border-redpen" },
  ink: { text: "text-ink", bar: "bg-ink", hover: "hover:border-ink/60 focus-visible:border-ink" },
} as const;

function DeskSlip({ desk, index }: { desk: Desk; index: number }) {
  const tone = TONE[desk.tone];
  return (
    <Link
      href={desk.href}
      className={cn(
        "group relative block border border-border bg-card shadow-[0_18px_40px_-28px_oklch(0.3_0.05_60/0.5)] outline-none animate-rise",
        "transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_48px_-26px_oklch(0.3_0.05_60/0.55)]",
        "focus-visible:ring-2 focus-visible:ring-ring/60 dark:shadow-[0_18px_40px_-20px_oklch(0_0_0/0.8)]",
        tone.hover,
      )}
      style={{ animationDelay: `${0.35 + index * 0.12}s` }}
    >
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1.5", tone.bar)} />
      <div className="margin-rule py-5 pr-5 pl-12 [--margin:2.25rem] sm:pr-6 sm:pl-[4.25rem] sm:[--margin:3.25rem]">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className={cn("font-mono text-[0.62rem] tracking-[0.18em] uppercase", tone.text)}>{desk.title} desk</p>
            <h2 className="mt-2 font-display text-2xl leading-tight sm:text-[1.7rem]">{desk.heading}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Shared demo login · no password</p>
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "mt-1 grid size-10 shrink-0 place-items-center border border-border bg-background transition-colors duration-300",
              "group-hover:border-current",
              tone.text,
            )}
          >
            <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </span>
        </div>

        <ul className="mt-5 space-y-1.5 text-[0.95rem]">
          {desk.can.map((c) => (
            <li key={c} className="flex items-center gap-2.5">
              <svg viewBox="0 0 16 14" aria-hidden="true" className={cn("h-3 w-3.5 shrink-0", tone.text)}>
                <path d="M1.5 7.5 L6 12 L14.5 1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {c}
            </li>
          ))}
        </ul>

        <dl className="mt-5 grid gap-x-6 gap-y-1 border-t border-dashed border-border pt-3 text-sm sm:grid-cols-2">
          {desk.facts.map((f) => (
            <div key={f.k} className="flex min-w-0 items-baseline gap-2">
              <dt className="shrink-0 text-muted-foreground">{f.k}</dt>
              <dd className="truncate font-medium tabular-nums">{f.v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <span className="sr-only">Sign in as {desk.title.toLowerCase()}</span>
    </Link>
  );
}

export default async function SignInPage() {
  const desks = await loadDesks();

  return (
    <div className="grid min-h-svh grid-cols-1 [&>*]:min-w-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <a
        href="#main"
        className="sr-only z-50 bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      {/* The stone */}
      <aside className="dark grain relative flex flex-col overflow-hidden bg-background px-6 py-6 text-foreground sm:px-10 lg:sticky lg:top-0 lg:h-svh lg:py-10 [.dark_&]:bg-[oklch(0.125_0.01_258)]">
        <div aria-hidden="true" className="streak absolute top-1/2 -left-1/3 h-40 w-[170%] -rotate-[14deg] opacity-[0.07] blur-3xl" />
        <Link href="/" aria-label="Touchstone home" className="relative w-fit rounded-sm animate-fade">
          <Wordmark />
        </Link>

        <div className="relative my-auto hidden py-10 lg:block">
          <TouchstoneArt className="mx-auto w-full max-w-[22rem]" />
        </div>

        <blockquote className="relative mt-6 max-w-sm animate-rise lg:mt-0" style={{ animationDelay: "1.4s" }}>
          <p className="font-display text-2xl leading-snug text-balance sm:text-[1.7rem]">
            A touchstone tests gold by the streak it leaves.
          </p>
          <p className="mt-2 text-foreground/65">We test a mark by the line it quotes.</p>
        </blockquote>
      </aside>

      {/* The paper */}
      <main id="main" className="grain relative flex flex-col px-5 py-6 sm:px-10 lg:px-16 lg:py-10">
        <div className="flex items-center justify-between animate-fade">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Home
          </Link>
          <ModeToggle />
        </div>

        <div className="mx-auto my-auto w-full max-w-xl py-12">
          <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase animate-rise">
            Demo sign-in
          </p>
          <h1 className="mt-4 font-display text-[clamp(2.6rem,5.5vw,3.8rem)] leading-[1.02] tracking-[-0.015em] text-balance animate-rise" style={{ animationDelay: "0.08s" }}>
            Whose desk is this?
          </h1>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-foreground/75 animate-rise" style={{ animationDelay: "0.16s" }}>
            Pick your side of the desk. Both are shared demo logins on a synthetic course, so look around freely.
          </p>

          <div className="mt-10 grid gap-5">
            {desks.map((desk, i) => (
              <DeskSlip key={desk.title} desk={desk} index={i} />
            ))}
          </div>

          <p className="mt-8 flex items-start gap-2 text-sm text-muted-foreground animate-rise" style={{ animationDelay: "0.7s" }}>
            <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 bg-gold" />
            Real sign-in with Amazon Cognito comes with the backend. Until then, nothing you do here is saved.
          </p>
        </div>
      </main>
    </div>
  );
}
