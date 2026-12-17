import { cn } from "@touchstone/ui/lib/utils";
import { LogOut } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { LogoMark } from "@/components/logo";
import { ModeToggle } from "@/components/mode-toggle";

const ROLE = {
  teacher: { label: "Instructor desk", home: "/instructor", className: "text-redpen border-redpen/40" },
  student: { label: "Student desk", home: "/student", className: "text-ink border-ink/40" },
} as const satisfies Record<string, { label: string; home: Route; className: string }>;

/** The bar on every signed-in screen. */
export function AppHeader({ role }: { role: keyof typeof ROLE }) {
  const r = ROLE[role];
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-5 sm:px-8">
        <Link href="/" aria-label="Touchstone home" className="flex items-center gap-2 rounded-sm">
          <LogoMark className="size-6" />
          <span translate="no" className="hidden font-display text-lg sm:inline">
            Touchstone
          </span>
        </Link>
        <span aria-hidden="true" className="h-5 w-px bg-border" />
        <Link
          href={r.home}
          className={cn("border px-2 py-0.5 font-mono text-[0.6rem] tracking-[0.16em] uppercase hover:bg-accent/60", r.className)}
        >
          {r.label}
        </Link>

        <div className="ml-auto flex items-center gap-1">
          <span className="mr-2 hidden items-center gap-1.5 font-mono text-[0.6rem] tracking-[0.14em] text-muted-foreground uppercase sm:inline-flex">
            <span aria-hidden="true" className="size-1.5 bg-gold" />
            Demo data
          </span>
          <ModeToggle />
          <Link
            href="/sign-in"
            className="inline-flex h-8 items-center gap-1.5 px-2.5 text-sm text-foreground/70 hover:bg-muted hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
            <span className="sr-only sm:hidden">Sign out</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
