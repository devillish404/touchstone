"use client";

import { cn } from "@touchstone/ui/lib/utils";
import { Check, FileText, LoaderCircle, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { uploadProblem } from "@/components/teacher/paper-upload";
import { api, problemText, uploadPdf } from "@/lib/auth/client";
import { isLive } from "@/lib/config";

const MB = 1024 * 1024;

/**
 * The student's own copy. The PDF must start AFTER the front page, so no name,
 * roll number or ID is ever uploaded. Checked against the upload contract; live mode
 * uploads it and starts marking, fixture mode sends nothing.
 */
export function CopyUpload({ examId }: { examId: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [noName, setNoName] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const chosen = useRef<File | null>(null);
  const router = useRouter();

  function take(f: File | undefined) {
    if (!f) return;
    const problem = uploadProblem(f, "copy");
    if (problem) {
      setError(problem);
      setFile(null);
      return;
    }
    setError(null);
    setSent(false);
    chosen.current = f;
    setFile({ name: f.name, size: f.size });
  }

  if (sent && file) {
    return (
      <div role="status" className="ruled border border-border px-5 py-10 text-center [--margin:2.5rem] sm:[--margin:4rem]">
        <p className="font-hand text-2xl text-redpen">Checked. Ready to hand in.</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Demo: <span className="font-mono">{file.name}</span> stays on your computer. When the backend is live it is uploaded, read and marked, and you see your marks once your instructor releases them.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      aria-busy={busy}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file || !chosen.current) return setError("Choose your PDF first.");
        if (!noName) return setError("Check that your PDF has no name, roll number or ID on it.");
        if (!isLive) {
          setSent(true);
          toast("Copy checked", { description: "Demo: nothing was uploaded." });
          return;
        }
        setBusy(true);
        setError(null);
        try {
          const pdfKey = await uploadPdf(examId, "copy", chosen.current);
          await api("createCopy", { params: { examId }, body: { pdfKey } });
          toast("Copy handed in", { description: "It's being read and marked now. You'll see your marks once your instructor releases them." });
          router.refresh();
        } catch (err) {
          setError(problemText(err));
          setBusy(false);
        }
      }}
      className="grid gap-6"
    >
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
          "flex flex-col items-center gap-3 border border-dashed px-5 py-10 text-center transition-colors",
          file ? "border-border bg-card" : "border-foreground/30",
          dragging && "border-redpen/70 bg-accent/40",
        )}
      >
        <span aria-hidden="true" className={cn("grid h-14 w-11 place-items-center border", file ? "-rotate-2 border-border bg-paper shadow-[0_8px_18px_-10px_oklch(0.3_0.05_60/0.5)] dark:bg-paper-deep" : "border-foreground/30")}>
          <FileText className="size-5 text-foreground/60" />
        </span>
        {file ? (
          <p className="text-sm">
            <span className="font-mono">{file.name}</span>
            <span className="text-muted-foreground"> · {(file.size / MB).toFixed(1)}&nbsp;MB</span>
          </p>
        ) : (
          <p className="font-hand text-xl text-foreground/70">Drop your PDF here</p>
        )}
        <input
          ref={input}
          id={id}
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
          className="inline-flex h-10 items-center gap-2 border border-border bg-background px-4 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Upload className="size-4" aria-hidden="true" />
          {file ? "Choose another PDF" : "Choose PDF"}
        </button>
        <p className="text-xs text-muted-foreground">One PDF, up to 50&nbsp;MB</p>
      </div>

      <label className="flex items-start gap-3 text-[0.95rem]">
        <input type="checkbox" checked={noName} onChange={(e) => setNoName(e.target.checked)} className="mt-1 size-4 shrink-0 accent-[var(--redpen)]" />
        <span>My PDF starts after the front page. It doesn&rsquo;t show my name, roll number or student ID anywhere.</span>
      </label>

      {error ? (
        <p role="alert" className="text-sm text-redpen">
          {error}
        </p>
      ) : null}

      <div>
        <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 bg-primary px-5 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60">
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
          {busy ? "Uploading…" : "Hand in my copy"}
        </button>
      </div>
    </form>
  );
}
