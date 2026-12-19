import { cn } from "@touchstone/ui/lib/utils";

/**
 * The touchstone at work: gold is rubbed across the black stone, catches the
 * light, then wears away, over and over until the page is ready. With reduced
 * motion it is a still stone with its streaks. Motion lives in globals.css.
 */
export function StoneLoader({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-20 overflow-visible", className)}>
      <g className="stone-rock">
        <path
          d="M5 9.5 14.5 4l12 4.5 1.5 13-9.5 6.5L6 24.5z"
          className="fill-basalt stroke-foreground/20 dark:fill-[oklch(0.12_0.01_258)] dark:stroke-gold/40"
          strokeWidth="0.5"
          strokeLinejoin="round"
        />
        {/* the worn edge where the faces meet */}
        <path d="M5 9.5 15.5 11.5 26.5 8.5M15.5 11.5 18.5 28" className="stroke-white/10" strokeWidth="0.4" fill="none" />
        <g fill="none" strokeLinecap="round">
          <path pathLength={1} d="M9 20.5c4.5-2.2 9-5.6 14.5-10" className="stone-streak stroke-gold" strokeWidth="2.4" />
          <path pathLength={1} d="M11 23.2c3.4-1.5 7-3.9 11-7.2" className="stone-streak stroke-gold-deep [animation-delay:0.16s]" strokeWidth="1.1" />
          <path pathLength={1} d="M9 16.6c3-1.4 5.8-3.2 9-5.8" className="stone-streak stroke-gold/60 [animation-delay:0.3s]" strokeWidth="0.6" />
          {/* light running along the fresh gold */}
          <path pathLength={1} d="M9 20.5c4.5-2.2 9-5.6 14.5-10" className="stone-glint stroke-[oklch(0.96_0.06_92)]" strokeWidth="1.1" />
        </g>
      </g>
    </svg>
  );
}

/** Fills the page area while a desk page loads. Waits a moment, so quick pages don't flash it. */
export default function Loader({ label = "Loading…" }: { label?: string }) {
  return (
    <main id="main" aria-busy="true" className="grid min-h-[calc(100svh-8rem)] place-items-center px-5">
      <div role="status" className="flex flex-col items-center gap-5 animate-fade [animation-delay:0.2s]">
        <StoneLoader />
        <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase">{label}</p>
      </div>
    </main>
  );
}
