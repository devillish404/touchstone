import { cn } from "@touchstone/ui/lib/utils";

/** A black touchstone with a streak of gold rubbed across it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <path
        d="M6.5 9.5C8.4 5.6 13 3.8 18.2 4.3c5.6.5 9.4 4.3 9.3 10.2-.1 6.6-4.4 12.6-11.4 13.2C9.6 28.3 4.4 24.6 4.2 18.3c-.1-3.3.8-6.2 2.3-8.8Z"
        className="fill-[oklch(0.24_0.012_60)] stroke-transparent dark:stroke-foreground/35"
        strokeWidth="1"
      />
      <path d="M8.8 19.6c3.9-1.1 8.6-3.4 14.6-7.6" className="stroke-gold" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M11.4 22.5c2.6-.8 5.2-2 8.4-4.1" className="stroke-gold opacity-60" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="cn-font-heading text-xl font-semibold tracking-tight">Touchstone</span>
    </span>
  );
}
