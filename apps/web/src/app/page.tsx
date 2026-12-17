import { buttonVariants } from "@touchstone/ui/components/button";
import { FaqAccordion } from "@touchstone/ui/components/faq-accordion";
import TextAnimation from "@touchstone/ui/components/stagger-text";
import { cn } from "@touchstone/ui/lib/utils";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { HeroSheet } from "@/components/landing/hero-sheet";
import { Wordmark } from "@/components/logo";
import { ModeToggle } from "@/components/mode-toggle";
import { isLive } from "@/lib/config";

const REPO_URL = "https://github.com/devillish404/touchstone";

type Actor = "teacher" | "ai" | "code";

const ACTOR: Record<Actor, { label: string; className: string }> = {
  teacher: { label: "Instructor", className: "text-redpen border-redpen/40" },
  ai: { label: "AI suggests", className: "text-ink border-ink/40" },
  code: { label: "Code decides", className: "text-foreground border-foreground/40" },
};

const FLOW: { actor: Actor; title: string; body: string }[] = [
  {
    actor: "teacher",
    title: "Set up the course, add an exam",
    body: "One course per section, joined once with a code. Add a quiz, mid-sem or end-sem, and upload its question paper, plus your marking scheme if you have one.",
  },
  {
    actor: "ai",
    title: "A step rubric is drafted",
    body: "Each question is broken into the steps that earn marks: formula, substitution, answer, unit, value points.",
  },
  {
    actor: "teacher",
    title: "You edit it, then lock it",
    body: "Steps the AI added are labelled, so nothing slips in unseen. Only a locked rubric can mark a copy.",
  },
  {
    actor: "ai",
    title: "Every step gets a proposal",
    body: "The handwriting is read and split by question. Each step gets full, partial or none, with a quote from the student's own answer.",
  },
  {
    actor: "code",
    title: "The quote is checked",
    body: "No quote in the answer, no mark. Marks are capped at the rubric, totals are added by code, and doubtful marks are flagged.",
  },
  {
    actor: "teacher",
    title: "You review only the flagged steps",
    body: "Approve or override. Your word wins, and the copy's total is worked out again on the spot.",
  },
];

const FAQ = [
  {
    question: "Does the AI decide the final marks?",
    answer:
      "No. The model only proposes a mark for each step, with a quote and how sure it is. Plain code checks the quote is really in the answer, keeps the mark within the rubric and adds up the total. The model has nowhere to put a total.",
  },
  {
    question: "What happens if the quote isn't in the student's answer?",
    answer:
      "The step gets 0 and a flag that says the quote wasn't found. The same goes for marks proposed with no evidence at all. A diagram or other region is never marked on its own: a person has to look.",
  },
  {
    question: "Which marks will I have to check?",
    answer:
      "Only the flagged ones: where the model was less than sure, the handwriting was hard to read, the verdict didn't match the marks, or partial marks were given on an all-or-nothing step. Everything else you can trust or spot-check.",
  },
  {
    question: "Which courses can it evaluate?",
    answer:
      "Answers written in English with steps or points to check: derivations and numericals in physics, maths and engineering, and theory answers marked by value points. A diagram is never marked on its own: a person has to look.",
  },
  {
    question: "What happens to the students' answer books?",
    answer:
      "Scans start after the cover page, so no name, roll number or student ID is ever uploaded. A copy is only known as \u201cCopy 07\u201d. Scans stay in a private bucket, and students see their result only after you release it.",
  },
];

function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase", className)}>
      {children}
    </p>
  );
}

function SiteHeader() {
  return (
    <header className="relative z-10 animate-fade">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="Touchstone home" className="rounded-sm outline-offset-4">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 text-sm">
          <a href="#how" className="hidden px-3 py-2 text-foreground/70 hover:text-foreground sm:inline">
            How it works
          </a>
          <a href="#questions" className="hidden px-3 py-2 text-foreground/70 hover:text-foreground sm:inline">
            Questions
          </a>
          <ModeToggle />
          <Link href="/sign-in" className={cn(buttonVariants({ size: "lg" }), "ml-2 px-4 text-sm")}>
            Try the demo
          </Link>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative mx-auto grid max-w-6xl items-center gap-14 [&>*]:min-w-0 px-5 pt-10 pb-24 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pt-16 lg:pb-32">
      <div>
        <Eyebrow className="animate-rise">
          End-semester season · College courses
        </Eyebrow>
        <h1 className="mt-6 font-display text-[clamp(2.9rem,7vw,5.4rem)] leading-[0.98] tracking-[-0.02em] text-balance">
          <TextAnimation delay={0.15}>Every mark,</TextAnimation>{" "}
          <span className="relative inline-block">
            <TextAnimation delay={0.35}>with its proof.</TextAnimation>
            <span aria-hidden="true" className="streak absolute -bottom-1 left-0 h-[0.14em] w-full animate-sweep" style={{ animationDelay: "0.9s" }} />
          </span>
        </h1>
        <p className="mt-8 max-w-xl text-lg leading-relaxed text-foreground/75 animate-rise" style={{ animationDelay: "0.6s" }}>
          Touchstone evaluates handwritten answer books step by step, against the rubric you lock. Each mark quotes the student&rsquo;s
          own line as evidence, so you check the doubtful ones instead of the whole pile.
        </p>
        <div className="mt-10 flex flex-wrap items-center gap-3 animate-rise" style={{ animationDelay: "0.75s" }}>
          <Link href="/sign-in" className={cn(buttonVariants({ size: "lg" }), "group h-12 gap-2 px-6 text-[0.95rem]")}>
            Open the demo
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <a href="#how" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 px-6 text-[0.95rem]")}>
            See how a copy is marked
          </a>
        </div>
        <p className="mt-6 max-w-md text-sm text-muted-foreground animate-rise" style={{ animationDelay: "0.9s" }}>
          {isLive
            ? "Try a shared demo desk on a synthetic exam, or create an account for your own course."
            : "The demo runs on a synthetic exam. No real student data, no sign-up."}
        </p>
      </div>

      <HeroSheet className="mx-auto w-full max-w-[30rem] lg:mr-0" />
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-8 border-t border-border">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
          <div className="lg:sticky lg:top-12 lg:self-start">
            <Eyebrow>How a copy is marked</Eyebrow>
            <h2 className="mt-4 font-display text-4xl leading-tight text-balance sm:text-5xl">
              The model reads and suggests. Code decides.
            </h2>
            <p className="mt-5 max-w-sm leading-relaxed text-foreground/70">
              Three hands touch every mark, and each one is labelled. You always know whether a line came from you, the AI, or
              the rules.
            </p>
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Who does what">
              {(Object.keys(ACTOR) as Actor[]).map((a) => (
                <li key={a} className={cn("border px-2.5 py-1 font-mono text-[0.62rem] tracking-wider uppercase", ACTOR[a].className)}>
                  {ACTOR[a].label}
                </li>
              ))}
            </ul>
          </div>

          <ol className="relative">
            {FLOW.map((step, i) => (
              <li key={step.title} className="group grid grid-cols-[3.5rem_1fr] border-b border-border py-7 first:pt-0 sm:grid-cols-[4.5rem_1fr_auto] sm:gap-x-4">
                <span className="font-display text-3xl text-gold-deep tabular-nums dark:text-gold" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-xl font-semibold">{step.title}</h3>
                  <p className="mt-2 max-w-lg leading-relaxed text-foreground/70">{step.body}</p>
                </div>
                <span
                  className={cn(
                    "col-start-2 mt-4 w-fit self-start border px-2 py-0.5 font-mono text-[0.6rem] tracking-wider uppercase sm:col-start-3 sm:mt-1",
                    ACTOR[step.actor].className,
                  )}
                >
                  {ACTOR[step.actor].label}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/** One step mark taken apart into its three layers (q2, step 3 of the demo copy). */
function ThreeLayers() {
  return (
    <section className="dark grain relative overflow-hidden bg-background text-foreground [.dark_&]:bg-[oklch(0.125_0.01_258)] [.dark_&]:border-y [.dark_&]:border-gold/15">
      <div aria-hidden="true" className="streak absolute top-[38%] -left-1/4 h-24 w-[150%] -rotate-[8deg] opacity-[0.09] blur-2xl" />
      <div className="relative mx-auto max-w-6xl px-5 py-24 sm:px-8">
        <div className="max-w-2xl">
          <Eyebrow>Three layers per mark</Eyebrow>
          <h2 className="mt-4 font-display text-4xl leading-tight text-balance sm:text-5xl">
            Rubbed against the stone, a mark shows what it&rsquo;s made of.
          </h2>
          <p className="mt-5 leading-relaxed text-foreground/70">
            A touchstone tests gold by the streak it leaves. Here is one real step from the demo copy, taken apart: what the AI said,
            what code made of it, and where you come in.
          </p>
        </div>

        <div className="mt-14 grid gap-px overflow-hidden border border-border bg-border lg:grid-cols-3">
          <article className="bg-card p-7">
            <p className="font-mono text-[0.62rem] tracking-wider text-ink uppercase">1 · Proposal · AI</p>
            <h3 className="mt-3 text-lg font-semibold">&ldquo;Partial, half a mark&rdquo;</h3>
            <dl className="mt-5 space-y-2.5 text-sm">
              <Row k="Quote" v={<span className="font-hand text-lg text-ink">R = 4</span>} />
              <Row k="Confidence" v="High" />
              <Row k="Mistake" v="Missing unit" />
              <Row k="Reason" v="Correct value, but the unit (Ω) is missing." />
            </dl>
          </article>
          <article className="bg-card p-7">
            <p className="font-mono text-[0.62rem] tracking-wider text-foreground/80 uppercase">2 · Check · Code</p>
            <h3 className="mt-3 text-lg font-semibold">Quote found. Mark kept.</h3>
            <dl className="mt-5 space-y-2.5 text-sm">
              <Row k="Found on" v="Page 1, words 11–13" />
              <Row k="Reading confidence" v="0.95 (above 0.80)" />
              <Row k="Within the step's marks" v="0.5 of 1" />
              <Row k="Flags" v="None" />
            </dl>
          </article>
          <article className="relative bg-card p-7">
            <p className="font-mono text-[0.62rem] tracking-wider text-redpen uppercase">3 · Review · Instructor</p>
            <h3 className="mt-3 text-lg font-semibold">Your word wins.</h3>
            <p className="mt-5 text-sm leading-relaxed text-foreground/70">
              This step has no flags, so it doesn&rsquo;t wait for you. When a step is flagged, you approve it or override the marks
              with a note, and the copy&rsquo;s total is recomputed by code.
            </p>
            <p className="mt-6 inline-block -rotate-3 border-2 border-redpen px-3 py-1 font-hand text-xl font-bold text-redpen">
              2½ / 3
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9.5rem_1fr] items-baseline gap-3 border-b border-dashed border-border pb-2.5 last:border-0">
      <dt className="text-foreground/55">{k}</dt>
      <dd className="text-foreground/90">{v}</dd>
    </div>
  );
}

function Questions() {
  return (
    <section id="questions" className="scroll-mt-8">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
        <div>
          <Eyebrow>Questions instructors ask</Eyebrow>
          <h2 className="mt-4 font-display text-4xl leading-tight text-balance sm:text-5xl">No evidence, no mark.</h2>
          <p className="mt-5 max-w-sm leading-relaxed text-foreground/70">The rules are plain, and they are the same for every copy.</p>
        </div>
        <FaqAccordion items={FAQ} />
      </div>
    </section>
  );
}

function ClosingCall() {
  return (
    <section className="border-t border-border">
      <div className="ruled mx-auto max-w-6xl border-x border-border px-5 py-20 [--margin:2.5rem] sm:px-8 sm:[--margin:4rem]">
        <div className="pl-8 sm:pl-16">
          <p className="font-hand text-2xl text-redpen">Next semester starts in January.</p>
          <h2 className="mt-2 max-w-3xl font-display text-4xl leading-tight text-balance sm:text-5xl">
            Evaluate the pile over the break. Show every student where the marks went.
          </h2>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/sign-in" className={cn(buttonVariants({ size: "lg" }), "group h-12 gap-2 px-6 text-[0.95rem]")}>
              Open the demo
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <Wordmark className="text-foreground" />
        <p>Built for Winter Hacks (WeMakeDevs × AWS). Demo data is synthetic.</p>
        <a href={REPO_URL} className="underline-offset-4 hover:text-foreground hover:underline">
          Source on GitHub
        </a>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <div className="grain min-h-svh overflow-x-clip">
      <a
        href="#main"
        className="sr-only z-50 bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">
        <Hero />
        <HowItWorks />
        <ThreeLayers />
        <Questions />
        <ClosingCall />
      </main>
      <SiteFooter />
    </div>
  );
}
