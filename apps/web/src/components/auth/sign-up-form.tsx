"use client";

import { autoSignIn, confirmSignUp, resendSignUpCode, signUp } from "aws-amplify/auth";
import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Field, describedBy, inputClass } from "@/components/forms/field";
import { problemText } from "@/lib/auth/client";

import { submitClass } from "./auth-shell";

const PASSWORD_RULE = "At least 10 characters, with a lowercase letter and a number.";

/**
 * Two steps: details, then the 6-digit code Cognito emails. After the code the
 * person is signed in and picks instructor or student (once).
 * `confirmEmail` opens straight on the code step (an account that never confirmed).
 */
export function SignUpForm({ confirmEmail }: { confirmEmail?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(confirmEmail ?? "");
  const [step, setStep] = useState<"details" | "code">(confirmEmail ? "code" : "details");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const address = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const found: Record<string, string> = {};
    if (!name) found.name = "Enter your name as students and colleagues know it.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) found.email = "Enter an email address, like you@college.edu.";
    if (password.length < 10 || !/[a-z]/.test(password) || !/\d/.test(password)) found.password = PASSWORD_RULE;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const { nextStep } = await signUp({
        username: address,
        password,
        options: { userAttributes: { email: address, name }, autoSignIn: true },
      });
      setEmail(address);
      if (nextStep.signUpStep === "CONFIRM_SIGN_UP") setStep("code");
      else await finish();
    } catch (err) {
      setErrors({ form: problemText(err) });
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    try {
      await autoSignIn();
      router.push("/choose-role");
      router.refresh();
    } catch {
      // autoSignIn only works in the same tab that signed up: otherwise sign in by hand.
      toast("Email confirmed", { description: "Sign in with your new account." });
      router.push("/sign-in");
    }
  }

  async function onCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code") ?? "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) {
      setErrors({ code: "The code is the 6 digits in the email." });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const { nextStep } = await confirmSignUp({ username: email, confirmationCode: code });
      if (nextStep.signUpStep === "COMPLETE_AUTO_SIGN_IN" || nextStep.signUpStep === "DONE") await finish();
    } catch (err) {
      setErrors({ code: problemText(err) });
      setBusy(false);
    }
  }

  if (step === "code") {
    return (
      <form onSubmit={onCode} noValidate className="grid gap-5" aria-busy={busy}>
        <p className="text-[0.95rem] leading-relaxed">
          We sent a 6-digit code to <span className="font-medium break-all">{email}</span>. It can take a minute; check spam too.
        </p>
        <Field id="code" label="Code from the email" error={errors.code}>
          <input
            {...describedBy("code", errors.code)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            spellCheck={false}
            placeholder="123456…"
            className={`${inputClass} w-44 font-mono text-lg tracking-[0.3em]`}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button type="submit" disabled={busy} className={submitClass}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {busy ? "Checking…" : "Confirm email"}
          </button>
          <button
            type="button"
            className="text-sm font-medium underline decoration-border underline-offset-4 hover:decoration-foreground"
            onClick={async () => {
              try {
                await resendSignUpCode({ username: email });
                toast("New code sent", { description: `Check ${email}.` });
              } catch (err) {
                toast.error("Couldn't send a new code", { description: problemText(err) });
              }
            }}
          >
            Send a new code
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={onDetails} noValidate className="grid gap-5" aria-busy={busy}>
      <Field id="name" label="Your name" error={errors.name} hint="Shown on your desk and to your instructors.">
        <input {...describedBy("name", errors.name, "hint")} autoComplete="name" placeholder="Asha Rao…" className={inputClass} />
      </Field>
      <Field id="email" label="Email" error={errors.email}>
        <input {...describedBy("email", errors.email)} type="email" autoComplete="email" spellCheck={false} placeholder="you@college.edu…" className={inputClass} />
      </Field>
      <Field id="password" label="Password" error={errors.password} hint={PASSWORD_RULE}>
        <input {...describedBy("password", errors.password, PASSWORD_RULE)} type="password" autoComplete="new-password" className={inputClass} />
      </Field>
      {errors.form ? (
        <p role="alert" className="text-sm text-redpen">
          {errors.form}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="submit" disabled={busy} className={submitClass}>
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          {busy ? "Creating…" : "Create account"}
        </button>
        <p className="text-sm text-muted-foreground">
          Have an account?{" "}
          <Link href="/sign-in" className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
            Sign in
          </Link>
        </p>
      </div>
    </form>
  );
}
