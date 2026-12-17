"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";

/** Asks the AI to draft the rubric from the question paper. The page then shows "drafting" until it's ready. */
export function DraftRubricButton({ examId, retry = false }: { examId: string; retry?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!isLive) {
          toast("Drafting needs the live backend", { description: "Quiz 1 in the demo already has a locked rubric to explore." });
          return;
        }
        setBusy(true);
        try {
          await api("draftRubric", { params: { examId } });
          router.refresh();
        } catch (e) {
          toast.error("Couldn't start the draft", { description: problemText(e) });
          setBusy(false);
        }
      }}
      className="inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60"
    >
      {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
      {busy ? "Starting…" : retry ? "Try drafting again" : "Draft the rubric with AI"}
    </button>
  );
}
