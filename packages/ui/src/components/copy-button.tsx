"use client";

/**
 * Copy button from VengeanceUI (https://www.vengenceui.com), restyled with
 * Touchstone's tokens: square, hairline border, a red-pen tick once copied.
 * Announces the result to screen readers.
 */
import * as React from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@touchstone/ui/lib/utils";

export function CopyButton({ code, label = "Copy", className }: { code: string; label?: string; className?: string }) {
  const [hasCopied, setHasCopied] = React.useState(false);

  React.useEffect(() => {
    if (!hasCopied) return;
    const timeout = setTimeout(() => {
      setHasCopied(false);
    }, 2000);
    return () => clearTimeout(timeout);
  }, [hasCopied]);

  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "relative z-10 flex size-8 items-center justify-center border border-border bg-background text-foreground/70 outline-none",
        "transition-colors hover:border-foreground/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60",
        className,
      )}
      onClick={() => {
        void navigator.clipboard.writeText(code).then(() => setHasCopied(true));
      }}
    >
      {hasCopied ? <Check className="size-4 text-redpen" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">
        {hasCopied ? "Copied" : ""}
      </span>
    </button>
  );
}
