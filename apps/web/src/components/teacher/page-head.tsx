import { ArrowLeft } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

/** The top of every inner instructor page: a way back, an eyebrow, the title with its gold streak, and actions on the right. */
export function PageHead({
  back,
  eyebrow,
  title,
  lede,
  actions,
}: {
  back: { href: Route; label: React.ReactNode };
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <>
      <nav aria-label="Breadcrumb" className="animate-fade">
        <Link href={back.href} className="inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      </nav>
      <header className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          <p className="font-mono text-[0.68rem] tracking-[0.18em] text-muted-foreground uppercase animate-rise">{eyebrow}</p>
          <h1
            className="mt-3 font-display text-[clamp(2.2rem,4.5vw,3.4rem)] leading-[1.04] tracking-[-0.015em] text-balance animate-rise"
            style={{ animationDelay: "0.06s" }}
          >
            <span className="relative inline-block">
              {title}
              <span aria-hidden="true" className="streak absolute -bottom-1 left-0 h-[0.12em] w-full animate-sweep" style={{ animationDelay: "0.7s" }} />
            </span>
          </h1>
          {lede ? (
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-pretty text-foreground/75 animate-rise" style={{ animationDelay: "0.12s" }}>
              {lede}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-end gap-3 animate-rise lg:justify-end" style={{ animationDelay: "0.16s" }}>
            {actions}
          </div>
        ) : null}
      </header>
    </>
  );
}
