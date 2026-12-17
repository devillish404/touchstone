"use client";

import { MAX_UPLOAD_BYTES, UploadUrlRequest, type UploadPurpose } from "@touchstone/shared";
import { cn } from "@touchstone/ui/lib/utils";
import { FileText, Upload } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

const MB = 1024 * 1024;
const sizeLabel = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(1)}\u00a0MB` : `${Math.max(1, Math.round(bytes / 1024))}\u00a0KB`);

/**
 * Checks a file against the upload contract (PDF, at most 50 MB) before anything is sent.
 * Returns a plain-language problem, or null if the file is fine.
 */
export function uploadProblem(file: File, purpose: UploadPurpose): string | null {
  const parsed = UploadUrlRequest.safeParse({ purpose, fileName: file.name, contentType: file.type, sizeBytes: file.size });
  if (parsed.success) return null;
  if (file.type !== "application/pdf") return `${file.name} isn't a PDF. Scan or export it as a PDF first.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name} is ${sizeLabel(file.size)}. The limit is ${MAX_UPLOAD_BYTES / MB}\u00a0MB. Scan at a lower resolution and try again.`;
  return `${file.name} can't be uploaded. Try renaming it with a shorter name.`;
}

type Picked = { name: string; size: number };

/**
 * One paper the exam needs: the question paper, or the optional marking scheme.
 * The demo checks the file like the real upload would, then says plainly that
 * nothing was sent.
 */
export function PaperUpload({
  purpose,
  title,
  hint,
  storedKey,
  optional = false,
}: {
  purpose: Extract<UploadPurpose, "question_paper" | "marking_scheme">;
  title: string;
  hint: string;
  /** The S3 key the API returned, if this paper is already uploaded. */
  storedKey?: string;
  optional?: boolean;
}) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [dragging, setDragging] = useState(false);

  const fileName = picked?.name ?? storedKey?.split("/").pop();
  const has = Boolean(fileName);

  function take(file: File | undefined) {
    if (!file) return;
    const problem = uploadProblem(file, purpose);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPicked({ name: file.name, size: file.size });
    toast(`${title} checked: ${file.name}`, { description: "Demo: the file stays on your computer. Uploading comes with the backend." });
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        take(e.dataTransfer.files[0]);
      }}
      className={cn(
        "relative border px-4 py-4 transition-colors",
        has ? "border-border bg-card" : "border-dashed border-foreground/25",
        dragging && "border-redpen/70 bg-accent/40",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 grid h-11 w-9 shrink-0 place-items-center border",
            has ? "-rotate-2 border-border bg-paper shadow-[0_6px_14px_-8px_oklch(0.3_0.05_60/0.5)] dark:bg-paper-deep" : "border-foreground/25",
          )}
        >
          <FileText className={cn("size-4", has ? "text-foreground/70" : "text-foreground/40")} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 text-[0.95rem] font-semibold">
            {title}
            {optional ? <span className="font-mono text-[0.58rem] font-normal tracking-[0.14em] text-muted-foreground uppercase">Optional</span> : null}
          </p>
          {has ? (
            <>
              <p className="mt-0.5 truncate font-mono text-xs text-foreground/80" title={fileName}>
                {fileName}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {picked ? <>Checked · {sizeLabel(picked.size)} · not sent (demo)</> : "Uploaded"}
              </p>
            </>
          ) : (
            <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 pl-12">
        <input
          ref={input}
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60",
            has || optional ? "border border-border hover:bg-muted" : "bg-primary font-medium text-primary-foreground hover:bg-primary/85",
          )}
        >
          <Upload className="size-3.5" aria-hidden="true" />
          {has ? "Replace" : `Choose PDF`}
          <span className="sr-only"> for the {title.toLowerCase()}</span>
        </button>
        {!has ? <span className="hidden text-xs text-muted-foreground sm:inline">or drop it here · PDF, up to 50&nbsp;MB</span> : null}
      </div>
    </div>
  );
}
