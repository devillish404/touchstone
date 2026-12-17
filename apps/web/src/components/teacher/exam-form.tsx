"use client";

import { CreateExamRequest, type ExamKind } from "@touchstone/shared";
import { Check, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Choice, Field, describedBy, fieldErrors, inputClass } from "@/components/forms/field";
import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";
import { EXAM_KIND_LABEL } from "@/lib/exam-progress";
import { examHref } from "@/lib/routes";

const KINDS = (["quiz", "midsem", "endsem", "assignment", "other"] as const).map((value) => ({ value, label: EXAM_KIND_LABEL[value] }));
const DEFAULT_MARKS: Record<ExamKind, string> = { quiz: "10", midsem: "60", endsem: "100", assignment: "20", other: "" };

/** New exam in a course. Checked against the contract, then sent (live mode) or only checked (fixture mode). */
export function ExamForm({ courseId }: { courseId: string }) {
  const [kind, setKind] = useState<ExamKind>("quiz");
  const [marks, setMarks] = useState(DEFAULT_MARKS.quiz);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<CreateExamRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = CreateExamRequest.safeParse({
      courseId,
      title: String(f.get("title") ?? "").trim() || undefined,
      kind,
      maxMarks: marks.trim() === "" ? undefined : Number(marks),
    });
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error.issues);
      if (errs.maxMarks) errs.maxMarks = "Enter the paper's total, in whole or half marks.";
      setErrors(errs);
      setChecked(null);
      const first = Object.keys(errs)[0];
      if (first) document.getElementById(first)?.focus();
      return;
    }
    setErrors({});
    if (isLive) {
      setBusy(true);
      try {
        const exam = await api("createExam", { body: parsed.data });
        toast(`${exam.title} added`, { description: "Upload the question paper next." });
        router.push(examHref(courseId, exam.id));
        router.refresh();
      } catch (err) {
        toast.error("Couldn't add the exam", { description: problemText(err) });
        setBusy(false);
      }
      return;
    }
    setChecked(parsed.data);
    toast("Exam checked", { description: "Demo: nothing was saved." });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <Field id="title" label="Title" hint="What students will see, like “Quiz 2” or “Mid-semester exam”." error={errors.title}>
        <input {...describedBy("title", errors.title, "x")} autoComplete="off" placeholder="Quiz 2…" className={inputClass} />
      </Field>
      <Choice
        name="kind"
        legend="Kind"
        options={KINDS}
        value={kind}
        onChange={(k) => {
          setKind(k);
          if (DEFAULT_MARKS[k]) setMarks(DEFAULT_MARKS[k]);
        }}
      />
      <Field id="maxMarks" label="Total marks" hint="The locked rubric must add up to this." error={errors.maxMarks} className="max-w-[12rem]">
        <input
          {...describedBy("maxMarks", errors.maxMarks, "x")}
          value={marks}
          onChange={(e) => setMarks(e.target.value)}
          type="number"
          min={0.5}
          step={0.5}
          inputMode="decimal"
          autoComplete="off"
          className={`${inputClass} tabular-nums`}
        />
      </Field>

      <div className="flex flex-wrap items-center gap-4 border-t border-dashed border-border pt-6">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-10 items-center gap-2 bg-primary px-5 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60"
        >
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          Add exam
        </button>
        <p className="text-sm text-muted-foreground">Next you upload the question paper, and the AI drafts a rubric from it.</p>
      </div>

      {checked ? (
        <p role="status" className="flex items-start gap-2 border border-border bg-card px-4 py-3 text-sm">
          <Check className="mt-0.5 size-4 shrink-0 text-redpen" aria-hidden="true" />
          <span>
            {checked.title} · {EXAM_KIND_LABEL[checked.kind]} · {checked.maxMarks} marks looks right. Demo: nothing was saved.
          </span>
        </p>
      ) : null}
    </form>
  );
}
