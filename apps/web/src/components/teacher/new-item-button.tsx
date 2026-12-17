"use client";

import { Plus } from "lucide-react";
import { toast } from "sonner";

const COPY = {
  course: { button: "New course", slot: "Start a new course", toast: "Creating courses comes with the backend", hint: "The demo has one synthetic course ready to explore." },
  exam: { button: "New exam", slot: "Add an exam to this course", toast: "Adding exams comes with the backend", hint: "This course already has three synthetic exams to explore." },
} as const;

/** Creating things needs the API. In the demo it says so instead of pretending. */
export function NewItemButton({ kind, variant = "button" }: { kind: keyof typeof COPY; variant?: "button" | "slot" }) {
  const c = COPY[kind];
  const onClick = () => toast(c.toast, { description: c.hint });

  if (variant === "slot") {
    return (
      <button
        type="button"
        onClick={onClick}
        className="group flex min-h-36 w-full flex-col items-center justify-center gap-3 border border-dashed border-foreground/25 text-foreground/60 outline-none transition-colors hover:border-redpen/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <span className="grid size-10 place-items-center border border-current transition-transform group-hover:-rotate-6">
          <Plus className="size-4" aria-hidden="true" />
        </span>
        <span className="font-hand text-xl">{c.slot}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <Plus className="size-4" aria-hidden="true" />
      {c.button}
    </button>
  );
}
