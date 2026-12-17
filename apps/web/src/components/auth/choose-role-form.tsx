"use client";

import type { Role } from "@touchstone/shared";
import { cn } from "@touchstone/ui/lib/utils";
import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ApiCallError } from "@/lib/api/call";
import { api, currentRole, problemText } from "@/lib/auth/client";
import { homeFor } from "@/lib/auth/role";

import { submitClass } from "./auth-shell";

const OPTIONS = [
  { role: "teacher", title: "Instructor", heading: "I teach", line: "Run courses, lock rubrics, review flagged marks, release results.", tone: "redpen" },
  { role: "student", title: "Student", heading: "I'm a student", line: "Join courses with a code, upload your copies, see every mark's quote.", tone: "ink" },
] as const satisfies readonly { role: Role; title: string; heading: string; line: string; tone: "redpen" | "ink" }[];

const TONE = {
  redpen: { text: "text-redpen", bar: "bg-redpen", ring: "border-redpen" },
  ink: { text: "text-ink", bar: "bg-ink", ring: "border-ink" },
} as const;

/** Picked once. The API refuses a second choice, so the page says so before you choose. */
export function ChooseRoleForm() {
  const router = useRouter();
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picked = OPTIONS.find((o) => o.role === role);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!role) {
      setError("Choose instructor or student.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("chooseRole", { body: { role } });
    } catch (err) {
      if (!(err instanceof ApiCallError && err.code === "role_already_set")) {
        setError(problemText(err));
        setBusy(false);
        return;
      }
      // Already chosen (another tab, or an old token): go to the desk the account really has.
    }
    const held = await currentRole(true).catch(() => undefined);
    router.push(homeFor(held ?? role));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-10 grid gap-5" aria-busy={busy}>
      <fieldset className="grid gap-4">
        <legend className="sr-only">Your role</legend>
        {OPTIONS.map((o, i) => {
          const tone = TONE[o.tone];
          const on = role === o.role;
          return (
            <label
              key={o.role}
              className={cn(
                "relative block cursor-pointer border bg-card animate-rise transition-[border-color,box-shadow] duration-300 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/60",
                on ? cn(tone.ring, "shadow-[0_18px_40px_-28px_oklch(0.3_0.05_60/0.5)]") : "border-border hover:border-foreground/30",
              )}
              style={{ animationDelay: `${0.3 + i * 0.1}s` }}
            >
              <input type="radio" name="role" value={o.role} checked={on} onChange={() => setRole(o.role)} className="sr-only" />
              <span aria-hidden="true" className={cn("absolute inset-y-0 left-0 w-1.5 transition-opacity", tone.bar, on ? "opacity-100" : "opacity-35")} />
              <span className="flex items-start justify-between gap-4 py-5 pr-5 pl-8 sm:pl-10">
                <span className="min-w-0">
                  <span className={cn("block font-mono text-[0.62rem] tracking-[0.18em] uppercase", tone.text)}>{o.title}</span>
                  <span className="mt-1.5 block font-display text-2xl leading-tight">{o.heading}</span>
                  <span className="mt-1 block text-[0.95rem] text-foreground/75">{o.line}</span>
                </span>
                <span aria-hidden="true" className={cn("mt-1 grid size-6 shrink-0 place-items-center border", on ? cn(tone.ring, tone.text) : "border-border")}>
                  {on ? <span className={cn("size-3", tone.bar)} /> : null}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 bg-gold" />
        You choose this once. One email keeps one role; to use the other, sign up with a different email.
      </p>

      {error ? (
        <p role="alert" className="text-sm text-redpen">
          {error}
        </p>
      ) : null}

      <div>
        <button type="submit" disabled={busy || !role} className={submitClass}>
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          {busy ? "Setting up your desk…" : picked ? `Continue as ${picked.title.toLowerCase()}` : "Choose a role"}
        </button>
      </div>
    </form>
  );
}
