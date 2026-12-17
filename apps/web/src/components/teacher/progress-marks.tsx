import { cn } from "@touchstone/ui/lib/utils";

import { nextStage, type Stage } from "@/lib/exam-progress";

/** Five tiny squares: red when a stage is done, gold for the next one. Compact progress for lists. */
export function ProgressMarks({ stages, className }: { stages: Stage[]; className?: string }) {
  const next = nextStage(stages);
  const done = stages.filter((s) => s.done).length;
  return (
    <span className={cn("inline-flex items-center gap-1", className)} role="img" aria-label={`${done} of ${stages.length} stages done`}>
      {stages.map((s) => (
        <span
          key={s.key}
          title={`${s.label}: ${s.detail}`}
          className={cn(
            "size-2.5 border",
            s.done ? "border-redpen bg-redpen" : s.key === next?.key ? "border-gold-deep bg-gold dark:border-gold" : "border-foreground/30",
          )}
        />
      ))}
    </span>
  );
}
