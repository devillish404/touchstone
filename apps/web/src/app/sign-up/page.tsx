import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { isLive } from "@/lib/config";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ confirm?: string }> }) {
  if (!isLive) redirect("/sign-in"); // fixture mode has only the shared demo desks
  const { confirm } = await searchParams;

  return (
    <AuthShell
      eyebrow="New account"
      title={confirm ? "Confirm your email" : "Get a desk of your own"}
      lead={confirm ? "One more step before you sign in." : "Instructors and students both start here. You’ll pick which one you are right after."}
      back={{ href: "/sign-in", label: "Sign in" }}
    >
      <div className="mt-10 animate-rise" style={{ animationDelay: "0.24s" }}>
        <SignUpForm confirmEmail={confirm} />
      </div>
    </AuthShell>
  );
}
