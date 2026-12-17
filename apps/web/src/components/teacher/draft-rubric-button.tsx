"use client";

import { Sparkles } from "lucide-react";
import { toast } from "sonner";

/** Asks the AI to draft the rubric. In the demo it says so instead of pretending. */
export function DraftRubricButton({ retry = false }: { retry?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => toast("Drafting comes with the backend", { description: "Quiz 1 in the demo already has a locked rubric to explore." })}
      className="inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <Sparkles className="size-4" aria-hidden="true" />
      {retry ? "Try drafting again" : "Draft the rubric with AI"}
    </button>
  );
}
