import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthShell eyebrow="Sign in" title="Whose desk is this?" lead="Sign in to your desk. Instructors and students use the same door.">
      <div className="mt-10 animate-rise" style={{ animationDelay: "0.24s" }}>
        <Suspense>
          <SignInForm />
        </Suspense>
      </div>
    </AuthShell>
  );
}
