"use client";

import { LoaderCircle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Field, describedBy, inputClass } from "@/components/forms/field";
import { currentRole, problemText, signInWith } from "@/lib/auth/client";
import { safeNext } from "@/lib/auth/role";

import { submitClass } from "./auth-shell";

/** Email + password. Sends people to their desk, to choose a role, or to confirm their email. */
export function SignInForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const step = await signInWith(email, password);
      if (step === "confirm_sign_up") {
        router.push(`/sign-up?confirm=${encodeURIComponent(email)}` as Route);
        return;
      }
      const role = await currentRole();
      router.push(role ? safeNext(next, role) : "/choose-role");
      router.refresh();
    } catch (err) {
      setError(problemText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5" aria-busy={busy}>
      <Field id="email" label="Email">
        <input {...describedBy("email")} type="email" autoComplete="email" spellCheck={false} placeholder="you@college.edu…" className={inputClass} />
      </Field>
      <Field id="password" label="Password">
        <input {...describedBy("password")} type="password" autoComplete="current-password" className={inputClass} />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-redpen">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="submit" disabled={busy} className={submitClass}>
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className="text-sm text-muted-foreground">
          New here?{" "}
          <Link href="/sign-up" className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
            Create an account
          </Link>
        </p>
      </div>
    </form>
  );
}
