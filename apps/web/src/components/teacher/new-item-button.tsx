import { Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

const COPY = {
  course: { button: "New course", slot: "Start a new course" },
  exam: { button: "New exam", slot: "Add an exam to this course" },
} as const;

/** The way to the new-course or new-exam form: a button, or a dashed empty slot at the end of a list. */
export function NewItemButton({ kind, href, variant = "button" }: { kind: keyof typeof COPY; href: Route; variant?: "button" | "slot" }) {
  const c = COPY[kind];

  if (variant === "slot") {
    return (
      <Link
        href={href}
        className="group flex min-h-36 w-full flex-col items-center justify-center gap-3 border border-dashed border-foreground/25 text-foreground/60 outline-none transition-colors hover:border-redpen/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <span className="grid size-10 place-items-center border border-current transition-transform group-hover:-rotate-6">
          <Plus className="size-4" aria-hidden="true" />
        </span>
        <span className="font-hand text-xl">{c.slot}</span>
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <Plus className="size-4" aria-hidden="true" />
      {c.button}
    </Link>
  );
}
