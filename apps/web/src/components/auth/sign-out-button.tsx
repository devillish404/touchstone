"use client";

import { signOut } from "aws-amplify/auth";
import { LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import "@/lib/auth/client"; // configures Amplify in the browser
import { isLive } from "@/lib/config";

const className = "inline-flex h-8 items-center gap-1.5 px-2.5 text-sm text-foreground/70 hover:bg-muted hover:text-foreground disabled:opacity-60";

function Label() {
  return (
    <>
      <LogOut className="size-4" aria-hidden="true" />
      <span className="hidden sm:inline">Sign out</span>
      <span className="sr-only sm:hidden">Sign out</span>
    </>
  );
}

/** Fixture mode: back to the demo desks. Live mode: ends the Cognito session first. */
export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (!isLive) {
    return (
      <Link href="/sign-in" className={className}>
        <Label />
      </Link>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      className={className}
      onClick={async () => {
        setBusy(true);
        await signOut().catch(() => {});
        router.push("/sign-in");
        router.refresh();
      }}
    >
      <Label />
    </button>
  );
}
