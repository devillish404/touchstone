"use client";

import { MIN_OCR_CONFIDENCE, type CopyDetail, type Word } from "@touchstone/shared";
import { cn } from "@touchstone/ui/lib/utils";
import { useEffect, useRef } from "react";

/**
 * The student's pages. With page images (live mode) the words the evidence points
 * at are boxed in gold on the scan. Without them (the demo), each page is rebuilt
 * on ruled paper from what the reader read, word by word, on the line it was found.
 */
export function CopyPages({ detail, highlight }: { detail: CopyDetail; highlight: ReadonlySet<string> }) {
  const words = detail.transcript?.words ?? [];
  const pageCount = Math.max(detail.copy.pages.length, ...words.map((w) => w.page + 1), 0);
  const root = useRef<HTMLDivElement>(null);

  // Bring the first highlighted word into view when the instructor picks a step.
  useEffect(() => {
    root.current?.querySelector("[data-hit]")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [highlight]);

  if (pageCount === 0) {
    return <p className="border border-dashed border-border p-8 text-center font-hand text-xl text-foreground/60">No pages read yet.</p>;
  }

  return (
    <div ref={root} className="grid gap-6">
      {Array.from({ length: pageCount }, (_, page) => {
        const onPage = words.filter((w) => w.page === page);
        const image = detail.pageUrls.find((p) => p.index === page);
        const meta = detail.copy.pages.find((p) => p.index === page);
        return (
          <figure key={page} className="relative">
            <figcaption className="mb-1.5 font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase">
              Page {page + 1}
              {image ? "" : " · rebuilt from the transcript (demo)"}
            </figcaption>
            {image && meta ? (
              <div className="relative border border-border bg-paper shadow-[0_18px_40px_-28px_oklch(0.3_0.05_60/0.6)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived S3 link */}
                <img src={image.url} alt={`Page ${page + 1} of ${detail.copy.label}`} width={meta.width} height={meta.height} className="block h-auto w-full" />
                {onPage
                  .filter((w) => w.box && highlight.has(w.id))
                  .map((w) => (
                    <span
                      key={w.id}
                      data-hit=""
                      aria-hidden="true"
                      className="absolute bg-highlight mix-blend-multiply outline-2 outline-gold-deep dark:mix-blend-normal"
                      style={{ left: `${w.box!.x * 100}%`, top: `${w.box!.y * 100}%`, width: `${w.box!.w * 100}%`, height: `${w.box!.h * 100}%` }}
                    />
                  ))}
              </div>
            ) : (
              <RebuiltPage words={onPage} highlight={highlight} />
            )}
          </figure>
        );
      })}
    </div>
  );
}

function RebuiltPage({ words, highlight }: { words: Word[]; highlight: ReadonlySet<string> }) {
  const lines = new Map<number, Word[]>();
  for (const w of words) lines.set(w.line, [...(lines.get(w.line) ?? []), w]);
  const lastLine = Math.max(0, ...lines.keys());

  return (
    <div
      className="ruled relative overflow-hidden border border-border shadow-[0_18px_40px_-28px_oklch(0.3_0.05_60/0.6)] [--line:2.25rem] [--margin:3rem]"
      style={{ minHeight: `calc(var(--line) * ${lastLine + 5})` }}
    >
      {[...lines.entries()].map(([line, ws]) => (
        <p
          key={line}
          className="absolute right-3 left-[calc(var(--margin)+0.75rem)] flex flex-wrap gap-x-2.5 font-hand text-[1.35rem] leading-[var(--line)] text-ink"
          style={{ top: `calc(var(--line) * ${line + 1} - 0.3rem)` }}
        >
          {[...ws]
            .sort((a, b) => (a.box?.x ?? 0) - (b.box?.x ?? 0))
            .map((w) => {
              const hit = highlight.has(w.id);
              const unsure = w.confidence < MIN_OCR_CONFIDENCE;
              return (
                <span
                  key={w.id}
                  data-hit={hit ? "" : undefined}
                  title={unsure ? `Read with ${Math.round(w.confidence * 100)}% confidence` : undefined}
                  className={cn(
                    "relative px-0.5",
                    hit && "bg-highlight",
                    unsure && "underline decoration-redpen/70 decoration-dotted decoration-2 underline-offset-4",
                  )}
                >
                  {w.text}
                  {unsure ? <span className="sr-only"> (hard to read)</span> : null}
                </span>
              );
            })}
        </p>
      ))}
    </div>
  );
}
