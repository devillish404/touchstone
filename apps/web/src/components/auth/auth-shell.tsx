import { ArrowLeft } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Wordmark } from "@/components/logo";
import { ModeToggle } from "@/components/mode-toggle";
import { TouchstoneArt } from "@/components/touchstone-art";

/** The sign-in screens' frame: the dark stone on the left, the paper on the right. */
export function AuthShell({
  eyebrow,
  title,
  lead,
  back = { href: "/", label: "Home" },
  children,
}: {
  eyebrow: string;
  title: string;
  lead: React.ReactNode;
  back?: { href: Route; label: string };
  children: React.ReactNode;
}) {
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
          <p className="font-display text-2xl leading-snug text-balance sm:text-[1.7rem]">A touchstone tests gold by the streak it leaves.</p>
          <p className="mt-2 text-foreground/65">We test a mark by the line it quotes.</p>
        </blockquote>
      </aside>

      {/* The paper */}
      <main id="main" className="grain relative flex flex-col px-5 py-6 sm:px-10 lg:px-16 lg:py-10">
        <div className="flex items-center justify-between animate-fade">
          <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {back.label}
          </Link>
          <ModeToggle />
        </div>

        <div className="mx-auto my-auto w-full max-w-xl py-12">
          <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase animate-rise">{eyebrow}</p>
          <h1
            className="mt-4 font-display text-[clamp(2.6rem,5.5vw,3.8rem)] leading-[1.02] tracking-[-0.015em] text-balance animate-rise"
            style={{ animationDelay: "0.08s" }}
          >
            {title}
          </h1>
          <div className="mt-4 max-w-md text-lg leading-relaxed text-foreground/75 animate-rise" style={{ animationDelay: "0.16s" }}>
            {lead}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

/** A thin rule with a word in the middle ("or"). */
export function RuleWithWord({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 font-mono text-[0.62rem] tracking-[0.18em] text-muted-foreground uppercase">
      <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-border" />
      {children}
      <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-border" />
    </div>
  );
}

/** The one dark button the sign-in forms use. */
export const submitClass =
  "inline-flex h-11 items-center justify-center gap-2 bg-primary px-5 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60";
