import { cn } from "@touchstone/ui/lib/utils";

/** A black touchstone with the gold streak it leaves when it tests gold. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <path d="M5 9.5 14.5 4l12 4.5 1.5 13-9.5 6.5L6 24.5z" className="fill-basalt stroke-foreground/20 dark:fill-[oklch(0.12_0.01_258)] dark:stroke-gold/40" strokeWidth="1" />
      <path d="M9 20.5c4.5-2.2 9-5.6 14.5-10" className="stroke-gold" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M11 22.5c3-1.4 6-3.4 9.5-6.2" className="stroke-gold/50" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span translate="no" className="font-display text-xl tracking-tight">Touchstone</span>
    </span>
  );
}
