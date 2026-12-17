import { CopyButton } from "@touchstone/ui/components/copy-button";
import { cn } from "@touchstone/ui/lib/utils";

/** The course's join code, big enough to read out in class, with a copy button. */
export function JoinCode({ code, size = "md", className }: { code: string; size?: "md" | "lg"; className?: string }) {
  return (
    <div className={className}>
      <p className="font-mono text-[0.58rem] tracking-[0.16em] text-muted-foreground uppercase">Join code</p>
      <div className="mt-1.5 flex items-center gap-2">
        <span
          translate="no"
          className={cn(
            "border border-border bg-background font-mono tracking-[0.3em] tabular-nums",
            size === "lg" ? "px-3.5 py-1.5 text-2xl" : "px-2.5 py-1 text-lg",
          )}
        >
          {code}
        </span>
        <CopyButton code={code} label={`Copy join code ${code}`} className={size === "lg" ? "size-10" : undefined} />
      </div>
      <p className="mt-1.5 max-w-[15rem] text-xs text-muted-foreground">Students type this once to join the course.</p>
    </div>
  );
}
