"use client";

import { SaveRubricRequest, StepKind, type ChoiceRule, type Rubric } from "@touchstone/shared";
import { cn } from "@touchstone/ui/lib/utils";
import { LoaderCircle, Lock, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Choice } from "@/components/forms/field";
import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";
import { marksLabel } from "@/lib/copy-status";
import { QUESTION_KIND_LABEL, STEP_KIND_LABEL } from "@/lib/review-labels";

type Q = Rubric["questions"][number];
type S = Q["steps"][number];

const eyebrow = "font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase";
const field =
  "w-full border border-input bg-background px-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-redpen";

const SOURCE = {
  scheme: { label: "From your scheme", tone: "text-foreground/70 border-foreground/25" },
  ai_suggested: { label: "AI suggested", tone: "text-ink border-ink/40" },
  teacher: { label: "Added by you", tone: "text-redpen border-redpen/45" },
} as const;

const CHOICE_RULES = [
  { value: "first_attempted" as const, label: "First attempted counts" },
  { value: "best" as const, label: "Best side counts" },
];

/**
 * The rubric is the touchstone every copy is tested against. A locked version is
 * read-only; changing it makes a new draft version. Edits are checked against the
 * contract here, and the API checks the total against the exam before locking.
 */
export function RubricEditor({ rubric, examMaxMarks }: { rubric: Rubric; examMaxMarks: number }) {
  const [version, setVersion] = useState(rubric.version);
  const [status, setStatus] = useState(rubric.status);
  const [choiceRule, setChoiceRule] = useState<ChoiceRule>(rubric.choiceRule);
  const [questions, setQuestions] = useState<Q[]>(rubric.questions);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "lock" | "revise" | null>(null);
  const router = useRouter();
  const editing = status === "draft";
  const examId = rubric.examId;

  /** Takes the API's copy of the rubric as the one on screen. */
  function adopt(saved: Rubric) {
    setVersion(saved.version);
    setStatus(saved.status);
    setChoiceRule(saved.choiceRule);
    setQuestions(saved.questions);
  }

  async function run(action: "save" | "lock" | "revise", work: () => Promise<void>, failed: string) {
    setBusy(action);
    try {
      await work();
      router.refresh();
    } catch (e) {
      const message = problemText(e);
      setErrors({ form: message });
      toast.error(failed, { description: message });
    } finally {
      setBusy(null);
    }
  }

  const save = () =>
    check() &&
    (isLive
      ? run(
          "save",
          async () => {
            adopt(await api("saveRubric", { params: { examId }, body: { choiceRule, questions } }));
            toast(`Draft v${version} saved`);
          },
          "Couldn't save the draft",
        )
      : toast("Draft checked", { description: "Demo: not saved." }));

  const lock = () => {
    if (!check()) return;
    if (!isLive) {
      setStatus("locked");
      toast(`Rubric v${version} locked`, { description: `Demo: not saved. The API also checks it adds up to ${marksLabel(examMaxMarks)} before locking.` });
      return;
    }
    return run(
      "lock",
      async () => {
        await api("saveRubric", { params: { examId }, body: { choiceRule, questions } }); // lock exactly what's on screen
        const locked = await api("lockRubric", { params: { examId } });
        adopt(locked);
        toast(`Rubric v${locked.version} locked`, { description: "Copies handed in from now on are marked against it." });
      },
      "Couldn't lock the rubric",
    );
  };

  const revise = () => {
    if (!isLive) {
      setVersion((v) => v + 1);
      setStatus("draft");
      toast(`Draft v${version + 1} opened`, { description: "Copies already marked keep v" + version + ". Re-mark them after you lock the new version." });
      return;
    }
    return run(
      "revise",
      async () => {
        const draft = await api("reviseRubric", { params: { examId } });
        adopt(draft);
        toast(`Draft v${draft.version} opened`, { description: `Copies already marked keep v${draft.version - 1}. Re-mark them after you lock the new version.` });
      },
      "Couldn't open a new version",
    );
  };

  const spin = (action: typeof busy, icon: React.ReactNode) => (busy === action ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : icon);

  const updateQ = (qi: number, patch: Partial<Q>) => setQuestions((qs) => qs.map((q, i) => (i === qi ? { ...q, ...patch } : q)));
  const updateS = (qi: number, si: number, patch: Partial<S>) =>
    setQuestions((qs) => qs.map((q, i) => (i === qi ? { ...q, steps: q.steps.map((s, j) => (j === si ? { ...s, ...patch } : s)) } : q)));

  function check(): boolean {
    const parsed = SaveRubricRequest.safeParse({ choiceRule, questions });
    if (parsed.success) {
      setErrors({});
      return true;
    }
    const errs: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const [, qi, , si] = i.path;
      const key = typeof qi === "number" ? (typeof si === "number" ? `${qi}.${si}` : `${qi}`) : "form";
      errs[key] ??= i.message;
    }
    setErrors(errs);
    document.getElementById(`rq-${Object.keys(errs)[0]?.split(".")[0]}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    return false;
  }

  return (
    <div>
      {/* the bar that says what state the rubric is in */}
      <div className="sticky top-14 z-30 -mx-5 flex flex-wrap items-center justify-between gap-3 border-y border-border bg-background/90 px-5 py-3 backdrop-blur-md sm:-mx-8 sm:px-8">
        <p className="flex flex-wrap items-center gap-3 text-sm">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[0.6rem] tracking-[0.14em] uppercase",
              editing ? "border-ink/40 text-ink" : "border-redpen/50 text-redpen",
            )}
          >
            {editing ? null : <Lock className="size-3" aria-hidden="true" />}
            {editing ? "Draft" : "Locked"} · v{version}
          </span>
          <span className="text-muted-foreground">
            {questions.length} {questions.length === 1 ? "question" : "questions"} · paper worth {marksLabel(examMaxMarks)}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={save}
                className="inline-flex h-9 items-center gap-1.5 border border-border px-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60"
              >
                {spin("save", <Save className="size-4" aria-hidden="true" />)}
                Save draft
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={lock}
                className="inline-flex h-9 items-center gap-1.5 bg-redpen px-3 text-sm font-medium text-white outline-none hover:bg-redpen/90 focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60"
              >
                {spin("lock", <Lock className="size-4" aria-hidden="true" />)}
                Lock rubric
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={revise}
              className="inline-flex h-9 items-center gap-1.5 border border-border px-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-60"
            >
              {busy === "revise" ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              Make a new version
            </button>
          )}
        </div>
      </div>

      {errors.form ? (
        <p role="alert" className="mt-4 text-sm text-redpen">
          {errors.form}
        </p>
      ) : null}

      <div className="mt-8 grid gap-4 sm:max-w-xl">
        {editing ? (
          <Choice name="choiceRule" legend="When a student answers both sides of an OR choice" options={CHOICE_RULES} value={choiceRule} onChange={setChoiceRule} />
        ) : (
          <p className="text-sm">
            <span className={eyebrow}>OR choices · </span>
            {CHOICE_RULES.find((c) => c.value === choiceRule)?.label}
          </p>
        )}
      </div>

      <ol className="mt-8 grid gap-8">
        {questions.map((q, qi) => (
          <li key={q.id} id={`rq-${qi}`} className="ruled border border-border px-4 pt-5 pb-6 [--line:2.25rem] [--margin:3rem] sm:pl-16">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className={eyebrow}>
                  {q.section ? `${q.section} · ` : ""}
                  {QUESTION_KIND_LABEL[q.kind]}
                  {q.choiceGroup ? ` · OR choice ${q.choiceGroup}` : ""}
                </p>
                <h3 className="mt-1.5 font-display text-2xl">Q{q.number}</h3>
              </div>
              {editing ? (
                <label className="text-right text-xs font-semibold">
                  Marks
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0.5}
                    step={0.5}
                    value={q.maxMarks}
                    onChange={(e) => updateQ(qi, { maxMarks: Number(e.target.value) })}
                    autoComplete="off"
                    className={cn(field, "mt-1 block h-9 w-20 text-right tabular-nums")}
                  />
                </label>
              ) : (
                <p className="tabular-nums">
                  <span className="text-xl font-semibold">{marksLabel(q.maxMarks)}</span>
                  <span className="text-muted-foreground"> marks</span>
                </p>
              )}
            </div>

            {editing ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
                <label className="text-xs font-semibold">
                  Question
                  <textarea value={q.text} onChange={(e) => updateQ(qi, { text: e.target.value })} rows={2} className={cn(field, "mt-1 block resize-y py-2 font-normal")} />
                </label>
                <label className="text-xs font-semibold">
                  Topic
                  <input value={q.topic} onChange={(e) => updateQ(qi, { topic: e.target.value })} autoComplete="off" className={cn(field, "mt-1 block h-9 font-normal")} />
                </label>
              </div>
            ) : (
              <p className="mt-2 max-w-3xl text-[1.02rem] leading-relaxed text-pretty">
                {q.text}
                <span className="ml-2 text-sm text-muted-foreground">· {q.topic}</span>
              </p>
            )}

            {errors[`${qi}`] ? (
              <p role="alert" className="mt-3 font-hand text-lg text-redpen">
                {errors[`${qi}`]}
              </p>
            ) : null}

            <ol className="mt-5 grid gap-2.5">
              {q.steps.map((s, si) => (
                <li key={s.id} className="border border-border bg-card px-3.5 py-3">
                  {editing ? (
                    <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_5.5rem_auto] sm:items-start">
                      <label className="text-xs font-semibold">
                        Kind
                        <select
                          value={s.kind}
                          onChange={(e) => updateS(qi, si, { kind: e.target.value as S["kind"] })}
                          className={cn(field, "mt-1 block h-9 bg-background font-normal")}
                        >
                          {StepKind.options.map((k) => (
                            <option key={k} value={k}>
                              {STEP_KIND_LABEL[k]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-semibold">
                        What earns it
                        <textarea
                          value={s.description}
                          onChange={(e) => updateS(qi, si, { description: e.target.value })}
                          rows={1}
                          className={cn(field, "mt-1 block min-h-9 resize-y py-1.5 font-normal")}
                        />
                      </label>
                      <label className="text-xs font-semibold">
                        Marks
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0.5}
                          step={0.5}
                          value={s.marks}
                          onChange={(e) => updateS(qi, si, { marks: Number(e.target.value) })}
                          autoComplete="off"
                          aria-invalid={errors[`${qi}.${si}`] ? true : undefined}
                          className={cn(field, "mt-1 block h-9 text-right font-normal tabular-nums")}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => updateQ(qi, { steps: q.steps.filter((_, j) => j !== si) })}
                        disabled={q.steps.length === 1}
                        aria-label={`Remove step: ${s.description}`}
                        className="mt-5 inline-flex size-9 items-center justify-center text-foreground/60 outline-none hover:bg-muted hover:text-redpen focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-30"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                      <label className="text-xs font-semibold sm:col-span-2 sm:col-start-2">
                        Also accept <span className="font-normal text-muted-foreground">(one per line)</span>
                        <textarea
                          value={s.acceptable.join("\n")}
                          onChange={(e) => updateS(qi, si, { acceptable: e.target.value.split("\n").filter((l, i, all) => l.trim() !== "" || i === all.length - 1) })}
                          onBlur={(e) => updateS(qi, si, { acceptable: e.target.value.split("\n").map((l) => l.trim()).filter(Boolean) })}
                          rows={1}
                          placeholder="Another valid method…"
                          className={cn(field, "mt-1 block min-h-9 resize-y py-1.5 font-normal")}
                        />
                      </label>
                      <label className="flex items-center gap-2 self-end pb-2 text-sm sm:col-start-2">
                        <input type="checkbox" checked={s.partialAllowed} onChange={(e) => updateS(qi, si, { partialAllowed: e.target.checked })} className="size-4 accent-[var(--redpen)]" />
                        Part marks allowed
                      </label>
                      {errors[`${qi}.${si}`] ? <p className="text-sm text-redpen sm:col-span-4">{errors[`${qi}.${si}`]}</p> : null}
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-[0.95rem] leading-snug">
                          <span className="mr-2 font-mono text-[0.6rem] tracking-[0.14em] text-muted-foreground uppercase">{STEP_KIND_LABEL[s.kind]}</span>
                          {s.description}
                        </p>
                        {s.acceptable.length > 0 ? (
                          <p className="mt-1 text-sm text-muted-foreground">Also accepts: {s.acceptable.join(" · ")}</p>
                        ) : null}
                        <p className="mt-1.5 flex flex-wrap gap-2">
                          <span className={cn("border px-1.5 py-0.5 font-mono text-[0.56rem] tracking-[0.1em] uppercase", SOURCE[s.source].tone)}>{SOURCE[s.source].label}</span>
                          <span className="border border-border px-1.5 py-0.5 font-mono text-[0.56rem] tracking-[0.1em] text-muted-foreground uppercase">
                            {s.partialAllowed ? "Part marks allowed" : "All or nothing"}
                          </span>
                        </p>
                      </div>
                      <p className="shrink-0 font-hand text-xl text-redpen tabular-nums">{marksLabel(s.marks)}</p>
                    </div>
                  )}
                </li>
              ))}
            </ol>
            {editing ? (
              <button
                type="button"
                onClick={() =>
                  updateQ(qi, {
                    steps: [
                      ...q.steps,
                      { id: `${q.id}-new-${Date.now().toString(36)}`, kind: "point", description: "New step", marks: 0.5, acceptable: [], partialAllowed: false, source: "teacher" },
                    ],
                  })
                }
                className="mt-3 inline-flex h-9 items-center gap-1.5 border border-dashed border-foreground/30 px-3 text-sm text-foreground/70 outline-none hover:border-redpen/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <Plus className="size-4" aria-hidden="true" />
                Add a step
              </button>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
