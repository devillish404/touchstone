import { cn } from "@touchstone/ui/lib/utils";

/**
 * A touchstone (kasauti) with gold being rubbed across it: the streaks draw
 * themselves on load. Decorative.
 */
export function TouchstoneArt({ className }: { className?: string }) {
  const streaks = [
    { d: "M92 236 C 150 214, 214 186, 300 146", w: 9, o: 1, at: 0.5 },
    { d: "M112 262 C 170 240, 236 210, 318 172", w: 5, o: 0.6, at: 0.85 },
    { d: "M84 206 C 128 190, 168 172, 226 146", w: 3, o: 0.4, at: 1.15 },
  ];

  return (
    <svg viewBox="0 0 400 360" aria-hidden="true" className={cn("overflow-visible", className)}>
      <defs>
        <linearGradient id="ts-stone" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="oklch(0.26 0.012 258)" />
          <stop offset="1" stopColor="oklch(0.11 0.008 258)" />
        </linearGradient>
        <linearGradient id="ts-gold" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="var(--gold-deep)" />
          <stop offset="0.5" stopColor="oklch(0.9 0.1 90)" />
          <stop offset="1" stopColor="var(--gold)" />
        </linearGradient>
        <filter id="ts-rough">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="3" />
        </filter>
      </defs>

      {/* shadow */}
      <ellipse cx="206" cy="318" rx="150" ry="14" fill="oklch(0 0 0 / 0.45)" className="animate-fade" />
      {/* the stone */}
      <path
        d="M46 150 L150 62 L306 54 L364 138 L350 262 L236 306 L84 292 L34 220 Z"
        fill="url(#ts-stone)"
        stroke="oklch(1 0 0 / 0.08)"
        strokeWidth="1.5"
        className="animate-rise"
      />
      <path d="M150 62 L306 54 L364 138" fill="none" stroke="oklch(1 0 0 / 0.1)" strokeWidth="1.5" />
      {/* gold streaks */}
      <g filter="url(#ts-rough)">
        {streaks.map((s) => (
          <path
            key={s.d}
            d={s.d}
            fill="none"
            stroke="url(#ts-gold)"
            strokeOpacity={s.o}
            strokeWidth={s.w}
            strokeLinecap="round"
            className="animate-draw"
            style={{ animationDelay: `${s.at}s`, ["--len" as string]: 260, animationDuration: "0.9s" }}
          />
        ))}
      </g>
    </svg>
  );
}
