"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { isLive } from "@/lib/config";

/**
 * While something runs in the background (a rubric draft, copies being marked),
 * re-renders the page every few seconds so its state shows up without a reload.
 * Pauses in background tabs. Renders nothing; does nothing in fixture mode.
 */
export function AutoRefresh({ everyMs = 5000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!isLive) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, everyMs);
    return () => window.clearInterval(timer);
  }, [router, everyMs]);
  return null;
}
