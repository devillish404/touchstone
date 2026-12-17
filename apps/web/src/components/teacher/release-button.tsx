"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

/**
 * Releasing results is the one step students notice, so it asks first. The API
 * decides whether results can go out; this only says what is still open.
 */
export function ReleaseButton({ released, waiting }: { released: boolean; waiting: number }) {
  const [asking, setAsking] = useState(false);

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
          onClick={() => {
            setAsking(false);
            toast("Release checked", { description: "Demo: nothing was released. Releasing results comes with the backend." });
          }}
          className="inline-flex h-9 items-center bg-redpen px-3 text-sm font-medium text-white outline-none hover:bg-redpen/90 focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          Release to students
        </button>
        <button type="button" onClick={() => setAsking(false)} className="inline-flex h-9 items-center px-3 text-sm text-foreground/70 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60">
          Not yet
        </button>
      </div>
    </div>
  );
}
