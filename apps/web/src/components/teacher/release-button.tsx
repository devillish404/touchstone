"use client";

import { LoaderCircle, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";

/**
 * Releasing results is the one step students notice, so it asks first. The API
 * decides whether results can go out; this only says what is still open.
 */
export function ReleaseButton({ examId, released, waiting }: { examId: string; released: boolean; waiting: number }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  if (released) return <p className="font-hand text-xl text-redpen">Results are out.</p>;

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="inline-flex h-10 items-center gap-2 border border-border px-4 text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <Send className="size-4" aria-hidden="true" />
        Release results
      </button>
    );
  }

  return (
    <div role="group" aria-label="Confirm release" className="max-w-sm border border-redpen/50 bg-card p-3 text-left">
      <p className="text-sm">
        Every student in the course will see their marks and feedback.
        {waiting > 0 ? <span className="text-redpen"> {waiting === 1 ? "1 mark still waits" : `${waiting} marks still wait`} for you.</span> : null}
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!isLive) {
              setAsking(false);
              toast("Release checked", { description: "Demo: nothing was released." });
              return;
            }
            setBusy(true);
            try {
              await api("releaseResults", { params: { examId } });
              toast("Results released", { description: "Students can see their marks and feedback now." });
              router.refresh();
            } catch (e) {
              toast.error("Couldn't release the results", { description: problemText(e) });
            } finally {
              setBusy(false);
              setAsking(false);
            }
          }}
          className="inline-flex h-9 items-center gap-2 bg-redpen px-3 text-sm font-medium text-white outline-none hover:bg-redpen/90 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60"
        >
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          Release to students
        </button>
        <button type="button" onClick={() => setAsking(false)} className="inline-flex h-9 items-center px-3 text-sm text-foreground/70 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60">
          Not yet
        </button>
      </div>
    </div>
  );
}
