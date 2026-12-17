import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { ChooseRoleForm } from "@/components/auth/choose-role-form";
import { isLive } from "@/lib/config";

export const metadata: Metadata = { title: "Choose your desk" };

/** First sign-in only (the proxy sends everyone else to their desk). */
export default function ChooseRolePage() {
  if (!isLive) redirect("/sign-in");

  return (
    <AuthShell
      eyebrow="One last thing"
      title="Which side of the desk?"
      lead="Touchstone shows instructors and students different desks. Pick the one that’s yours."
      back={{ href: "/sign-in", label: "Sign in" }}
    >
      <ChooseRoleForm />
    </AuthShell>
  );
}
