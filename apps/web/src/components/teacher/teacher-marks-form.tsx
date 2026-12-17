"use client";

import { SaveTeacherMarksRequest } from "@touchstone/shared";
import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Choice, inputClass } from "@/components/forms/field";
import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";

type Q = { id: string; number: string; maxMarks: number };

const SPLITS = [
  { value: "test" as const, label: "Test (counts in the number)" },
  { value: "tune" as const, label: "Tune (may improve prompts)" },
];

/** The instructor types in the marks they gave on paper, per question, to measure agreement honestly. */
export function TeacherMarksForm({ copies, questions }: { copies: { id: string; label: string }[]; questions: Q[] }) {
  const id = useId();
  const [split, setSplit] = useState<"test" | "tune">("test");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const marks = questions
      .map((q) => ({ questionId: q.id, raw: String(f.get(`q-${q.id}`) ?? "").trim(), max: q.maxMarks }))
      .filter((m) => m.raw !== "");
    const over = marks.find((m) => Number(m.raw) > m.max);
    if (over) {
      setError(`Q${questions.find((q) => q.id === over.questionId)?.number} is worth ${over.max}. Enter ${over.max} or less.`);
      return;
    }
    const parsed = SaveTeacherMarksRequest.safeParse({ split, marks: marks.map((m) => ({ questionId: m.questionId, marks: Number(m.raw) })) });
    if (!parsed.success || parsed.data.marks.length === 0) {
      setError(parsed.success ? "Enter the marks for at least one question." : "Marks go up in halves, like 1.5 or 2.");
      return;
    }
    setError(null);
    const copyId = String(f.get("copy") ?? "");
    const label = copies.find((c) => c.id === copyId)?.label ?? "the copy";
    if (!isLive) {
      toast(`Marks for ${label} checked`, { description: "Demo: not saved. The API stores them and recomputes agreement." });
      return;
    }
    setBusy(true);
    try {
      await api("saveTeacherMarks", { params: { copyId }, body: parsed.data });
      toast(`Marks for ${label} saved`, { description: "Agreement is worked out again with them." });
      router.refresh();
    } catch (err) {
      setError(problemText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <div>
        <label htmlFor={`${id}-copy`} className="text-sm font-semibold">
          Copy
        </label>
        <select id={`${id}-copy`} name="copy" className={`${inputClass} mt-1.5 max-w-xs font-mono text-sm`}>
          {copies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">Your marks on paper</legend>
        <p className="text-xs text-muted-foreground">Leave a question blank if the student didn&rsquo;t answer it.</p>
        <div className="mt-2 flex flex-wrap gap-3">
          {questions.map((q) => (
            <label key={q.id} className="text-xs">
              <span className="font-mono font-semibold">Q{q.number}</span> <span className="text-muted-foreground">/ {q.maxMarks}</span>
              <input
                name={`q-${q.id}`}
                type="number"
                inputMode="decimal"
                min={0}
                max={q.maxMarks}
                step={0.5}
                autoComplete="off"
                className={`${inputClass} mt-1 block w-20 text-right font-hand text-lg text-redpen tabular-nums`}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Choice name="split" legend="Which set" options={SPLITS} value={split} onChange={setSplit} />
      {error ? (
        <p role="alert" className="text-sm text-redpen">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60">
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          Save my marks
        </button>
      </div>
    </form>
  );
}
