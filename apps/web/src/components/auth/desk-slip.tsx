"use client";

import { cn } from "@touchstone/ui/lib/utils";
import { ArrowRight, LoaderCircle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { problemText, signInWith } from "@/lib/auth/client";
import type { DemoLogin } from "@/lib/config";

export type Desk = {
  href: Route;
  tone: "redpen" | "ink";
  title: string;
  heading: string;
  note: string;
  can: string[];
  facts: { k: string; v: string }[];
};

const TONE = {
  redpen: { text: "text-redpen", bar: "bg-redpen", hover: "hover:border-redpen/60 focus-visible:border-redpen" },
  ink: { text: "text-ink", bar: "bg-ink", hover: "hover:border-ink/60 focus-visible:border-ink" },
} as const;

/**
 * One side of the desk on the sign-in page. In fixture mode it's a plain link;
 * in live mode it signs in to that side's shared demo account first.
 */
export function DeskSlip({ desk, index, demo }: { desk: Desk; index: number; demo?: DemoLogin }) {
  const tone = TONE[desk.tone];
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const className = cn(
    "group relative block w-full border border-border bg-card text-left shadow-[0_18px_40px_-28px_oklch(0.3_0.05_60/0.5)] outline-none animate-rise",
    "transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_48px_-26px_oklch(0.3_0.05_60/0.55)]",
    "focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none dark:shadow-[0_18px_40px_-20px_oklch(0_0_0/0.8)]",
    tone.hover,
  );
  const style = { animationDelay: `${0.35 + index * 0.12}s` };

  const body = (
    <>
      <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1.5", tone.bar)} />
      <div className="margin-rule py-5 pr-5 pl-12 [--margin:2.25rem] sm:pr-6 sm:pl-[4.25rem] sm:[--margin:3.25rem]">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className={cn("font-mono text-[0.62rem] tracking-[0.18em] uppercase", tone.text)}>{desk.title} desk</p>
            <h2 className="mt-2 font-display text-2xl leading-tight sm:text-[1.7rem]">{desk.heading}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{desk.note}</p>
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "mt-1 grid size-10 shrink-0 place-items-center border border-border bg-background transition-colors duration-300",
              "group-hover:border-current",
              tone.text,
            )}
          >
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />}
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

        {desk.facts.length > 0 ? (
          <dl className="mt-5 grid gap-x-6 gap-y-1 border-t border-dashed border-border pt-3 text-sm sm:grid-cols-2">
            {desk.facts.map((f) => (
              <div key={f.k} className="flex min-w-0 items-baseline gap-2">
                <dt className="shrink-0 text-muted-foreground">{f.k}</dt>
                <dd className="truncate font-medium tabular-nums">{f.v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      <span className="sr-only">{busy ? "Signing in…" : `Sign in as ${desk.title.toLowerCase()}`}</span>
    </>
  );

  if (!demo) {
    return (
      <Link href={desk.href} className={className} style={style}>
        {body}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={className}
      style={style}
      disabled={busy}
      aria-busy={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await signInWith(demo.email, demo.password);
          router.push(desk.href);
          router.refresh();
        } catch (e) {
          toast.error("Couldn't open the demo desk", { description: problemText(e) });
          setBusy(false);
        }
      }}
    >
      {body}
    </button>
  );
}
