"use client";

import { CreateCourseRequest, type Term } from "@touchstone/shared";
import { Check, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Choice, Field, describedBy, fieldErrors, inputClass } from "@/components/forms/field";
import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";
import { TERM_LABEL } from "@/lib/exam-progress";
import { courseHref } from "@/lib/routes";

const TERMS = (Object.keys(TERM_LABEL) as Term[]).map((value) => ({ value, label: TERM_LABEL[value] }));

/**
 * New course. The form checks the request against the contract; the API makes the
 * course and its join code. In fixture mode nothing is sent.
 */
export function CourseForm() {
  const [term, setTerm] = useState<Term>("semester_1");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<CreateCourseRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim() || undefined;
    const parsed = CreateCourseRequest.safeParse({
      code: text("code")?.toUpperCase(),
      title: text("title"),
      department: text("department"),
      term,
      academicYear: text("academicYear"),
      section: text("section"),
    });
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error.issues);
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
        const course = await api("createCourse", { body: parsed.data });
        toast(`${course.code} created`, { description: `Students join with the code ${course.joinCode}.` });
        router.push(courseHref(course.id));
        router.refresh();
      } catch (err) {
        toast.error("Couldn't create the course", { description: problemText(err) });
        setBusy(false);
      }
      return;
    }
    setChecked(parsed.data);
    toast("Course checked", { description: "Demo: nothing was saved." });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <div className="grid gap-6 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <Field id="code" label="Course code" hint="As your college writes it." error={errors.code}>
          <input {...describedBy("code", errors.code, "x")} autoComplete="off" spellCheck={false} placeholder="EEE101…" className={`${inputClass} font-mono uppercase`} />
        </Field>
        <Field id="title" label="Course title" error={errors.title}>
          <input {...describedBy("title", errors.title)} autoComplete="off" placeholder="Electrical Sciences…" className={inputClass} />
        </Field>
      </div>
      <Field id="department" label="Department" optional error={errors.department}>
        <input {...describedBy("department", errors.department)} autoComplete="off" placeholder="Electrical and Electronics…" className={inputClass} />
      </Field>
      <Choice name="term" legend="Term" options={TERMS} value={term} onChange={setTerm} />
      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="academicYear" label="Academic year" hint="Like 2026-27." error={errors.academicYear}>
          <input {...describedBy("academicYear", errors.academicYear, "x")} defaultValue="2026-27" autoComplete="off" inputMode="numeric" className={`${inputClass} tabular-nums`} />
        </Field>
        <Field id="section" label="Section" optional hint="If the course has several sections." error={errors.section}>
          <input {...describedBy("section", errors.section, "x")} autoComplete="off" placeholder="2…" className={inputClass} />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t border-dashed border-border pt-6">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-10 items-center gap-2 bg-primary px-5 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60"
        >
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          Create course
        </button>
        <p className="text-sm text-muted-foreground">The join code is made for you when the course is created.</p>
      </div>

      {checked ? (
        <p role="status" className="flex items-start gap-2 border border-border bg-card px-4 py-3 text-sm">
          <Check className="mt-0.5 size-4 shrink-0 text-redpen" aria-hidden="true" />
          <span>
            <span translate="no" className="font-mono">
              {checked.code}
            </span>{" "}
            {checked.title} · {TERM_LABEL[checked.term]} {checked.academicYear}
            {checked.section ? ` · Section ${checked.section}` : ""} looks right. Demo: nothing was saved.
          </span>
        </p>
      ) : null}
    </form>
  );
}
