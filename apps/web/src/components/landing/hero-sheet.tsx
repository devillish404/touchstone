"use client";

import { AnimatedNumber } from "@touchstone/ui/components/animated-number";
import { cn } from "@touchstone/ui/lib/utils";
import { useEffect, useState } from "react";

/**
 * The hero: Q2 of the synthetic demo copy (fixtures/demo) being marked.
 * The student's lines write themselves in blue, then the red pen ticks each
 * step, the gold highlighter marks the quoted evidence, and the total adds up
 * as each tick lands. Plain CSS keyframes; the total uses VengeanceUI's
 * AnimatedNumber.
 */

// Seconds from page load. Kept in one place so the choreography reads top to bottom.
const T = {
  sheet: 0.25,
  question: 0.55,
  line: [0.95, 1.85, 2.85],
  tick: [3.65, 4.25, 4.85],
  tag: 5.35,
  circle: 5.7,
  feedback: 6.1,
} as const;

const LINES = [
  { text: "V = IR", marks: "1", quote: "V = IR" },
  { text: "R = V/I = 12/3", marks: "1", quote: "R = V/I = 12/3" },
  { text: "R = 4", marks: "½", quote: "R = 4", partial: true },
] as const;

const delay = (s: number) => ({ animationDelay: `${s}s` });

function Tick({ at, half }: { at: number; half?: boolean }) {
  return (
    <svg viewBox="0 0 28 24" aria-hidden="true" className="h-6 w-7 overflow-visible text-redpen">
      <path
        d={half ? "M3 13 L10 19 L17 9" : "M3 12 L10 19 L25 3"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-draw"
        style={{ ...delay(at), ["--len" as string]: 40 }}
      />
    </svg>
  );
}

function useRunningTotal() {
  // Whole marks only; the half mark is drawn by hand beside it.
  const [whole, setWhole] = useState(0);
  const [half, setHalf] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setWhole(2);
      setHalf(true);
      return;
    }
    const timers = [
      setTimeout(() => setWhole(1), T.tick[0] * 1000 + 200),
      setTimeout(() => setWhole(2), T.tick[1] * 1000 + 200),
      setTimeout(() => setHalf(true), T.tick[2] * 1000 + 200),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return { whole, half };
}

export function HeroSheet({ className }: { className?: string }) {
  const { whole, half } = useRunningTotal();

  return (
    <figure
      className={cn("relative animate-rise", className)}
      style={delay(T.sheet)}
      aria-label="Question 2 of a demo copy, marked step by step: 2.5 out of 3, the unit is missing."
    >
      {/* A second sheet peeking out underneath: the rest of the class's pile. */}
      <div aria-hidden="true" className="absolute inset-0 translate-x-3 translate-y-3 rotate-[1.6deg] border border-border bg-paper-deep shadow-sm dark:bg-[oklch(0.19_0.012_258)]" />

      <div className="ruled relative -rotate-[0.6deg] border border-border shadow-[0_1px_0_oklch(0_0_0/0.04),0_24px_48px_-24px_oklch(0.3_0.05_60/0.35)] dark:shadow-[0_24px_60px_-20px_oklch(0_0_0/0.7)]">
        {/* Sheet head */}
        <div className="flex h-9 items-end justify-between gap-3 pr-4 pl-[4.25rem] font-mono text-[0.62rem] tracking-wider text-muted-foreground uppercase">
          <span className="shrink-0">Copy 07</span>
          <span className="truncate">Class 10 Science · Pre-Board</span>
        </div>

        {/* Question line */}
        <div className="flex h-9 items-end">
          <span className="w-14 shrink-0 pb-1.5 text-center font-hand text-lg font-bold text-ink animate-fade" style={delay(T.question)}>
            Q2.
          </span>
          <p className="min-w-0 flex-1 truncate pr-4 pb-2 sm:pr-16 pl-3 text-[0.8rem] text-muted-foreground animate-fade" style={delay(T.question)}>
            A 12 V battery drives 3 A through a resistor. Find R.
          </p>
        </div>

        {/* The student's answer, one rule per line */}
        {LINES.map((line, i) => (
          <div key={line.text} className="flex h-9 items-end">
            <span className="w-14 shrink-0" />
            <div className="relative min-w-0 flex-1 pl-3">
              <span className="relative inline-block pb-0.5 font-hand text-[1.55rem] leading-none text-ink">
                <span
                  aria-hidden="true"
                  className="absolute inset-x-[-0.2rem] bottom-0.5 -z-0 h-[0.85em] bg-highlight animate-sweep"
                  style={delay(T.tick[i] + 0.1)}
                />
                <span className="relative animate-write" style={delay(T.line[i])}>
                  {line.text}
                </span>
              </span>
              {"partial" in line && line.partial ? (
                <span
                  className="absolute top-0 left-[8.4rem] font-hand text-base font-bold text-redpen animate-pop"
                  style={delay(T.tick[i] + 0.25)}
                >
                  unit?
                </span>
              ) : null}
            </div>
            {/* Right-hand marks column, as on a real copy */}
            <div className="flex w-[4.5rem] shrink-0 items-end justify-end gap-0.5 border-l border-[var(--margin-rule)] pr-3 pb-1">
              <Tick at={T.tick[i]} half={"partial" in line && line.partial} />
              <span className="font-hand text-xl leading-none font-bold text-redpen animate-fade" style={delay(T.tick[i] + 0.2)}>
                {line.marks}
              </span>
            </div>
          </div>
        ))}

        {/* Evidence tag + circled total */}
        <div className="flex h-[4.5rem] items-center justify-between pr-3 pl-[4.25rem]">
          <span
            className="inline-flex items-center gap-1.5 border border-gold-deep/50 bg-card px-2 py-1 font-mono text-[0.6rem] tracking-wide text-foreground/80 uppercase animate-pop"
            style={delay(T.tag)}
          >
            <span className="size-1.5 rounded-full bg-gold" />
            3 quotes found · high
          </span>

          <div className="relative flex items-baseline gap-1 px-3 py-1 font-hand font-bold text-redpen">
            <svg viewBox="0 0 120 64" aria-hidden="true" className="absolute -inset-x-2 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] overflow-visible">
              <path
                d="M62 6 C 22 4, 4 18, 8 36 C 12 56, 70 62, 102 50 C 122 40, 116 12, 84 7 C 74 5, 66 6, 58 9"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="animate-draw"
                style={{ ...delay(T.circle), ["--len" as string]: 320 }}
              />
            </svg>
            <span className={cn("flex items-baseline transition-opacity duration-300", whole > 0 ? "opacity-100" : "opacity-0")}>
              <AnimatedNumber value={whole} className="text-3xl leading-none" />
              <span className={cn("text-2xl leading-none transition-opacity duration-300", half ? "opacity-100" : "opacity-0")}>½</span>
            </span>
            <span className="text-xl leading-none text-redpen/80 animate-fade" style={delay(T.circle)}>
              /3
            </span>
          </div>
        </div>

        {/* Teacher's note */}
        <p className="min-h-9 pr-4 pl-[4.25rem] font-hand text-base leading-9 text-redpen animate-write sm:text-lg" style={delay(T.feedback)}>
          Method right. Always write the unit: R = 4 Ω
        </p>
        <div className="h-4" />
      </div>
    </figure>
  );
}
