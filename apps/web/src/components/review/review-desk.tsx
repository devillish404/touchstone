"use client";

import { ReviewDecision, type CopyDetail, type QuestionResult, type Rubric, type StepMark } from "@touchstone/shared";
import { cn } from "@touchstone/ui/lib/utils";
import { Check, Eye, PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";

import { CopyPages } from "@/components/review/copy-pages";
import { marksLabel } from "@/lib/copy-status";
import { FLAG_LABEL, MISTAKE_LABEL, QUESTION_KIND_LABEL, STEP_KIND_LABEL, VERDICT_LABEL, handMarks } from "@/lib/review-labels";

type Rq = Rubric["questions"][number];
type Rs = Rq["steps"][number];
type Decided = ReviewDecision & { local: true };

const eyebrow = "font-mono text-[0.6rem] tracking-[0.16em] text-muted-foreground uppercase";

/**
 * The review screen: the student's pages on one side, every step's mark on the other.
 * Three layers per step, never mixed: what the AI suggested (ink), what code decided
 * (plain), what the instructor decided (red pen). Totals come from the API only.
 */
export function ReviewDesk({ detail, rubric }: { detail: CopyDetail; rubric: Rubric }) {
  const result = detail.result!;
  const flaggedFirst = result.questions.flatMap((q) => q.steps).find((s) => s.flags.length > 0 && !s.review);
  const [selected, setSelected] = useState<string | undefined>(flaggedFirst?.stepId ?? result.questions[0]?.steps[0]?.stepId);
  const [decisions, setDecisions] = useState<Record<string, Decided>>({});
  const router = useRouter();

  /** Shows the decision at once; live mode then saves it, and the page re-renders with the API's new total. */
  async function decide(stepId: string, d: ReviewDecision) {
    setDecisions((all) => ({ ...all, [stepId]: { ...d, local: true } }));
    const done = d.action === "approve" ? "Mark approved" : "Mark changed";
    if (!isLive) {
      toast(done, { description: "Demo: not saved. The API records it and recomputes the total." });
      return;
    }
    try {
      const updated = await api("reviewStep", { params: { copyId: detail.copy.id, stepId }, body: d });
      toast(done, { description: `Total now ${marksLabel(updated.total)} of ${marksLabel(updated.maxTotal)}.` });
      router.refresh();
    } catch (e) {
      setDecisions(({ [stepId]: _undone, ...rest }) => rest);
      toast.error("Couldn't save that decision", { description: problemText(e) });
    }
  }

  const highlight = useMemo(() => {
    const step = result.questions.flatMap((q) => q.steps).find((s) => s.stepId === selected);
    return new Set(step?.check.wordIds ?? []);
  }, [result, selected]);

  const waiting = result.questions.flatMap((q) => q.steps).filter((s) => s.flags.length > 0 && !s.review && !decisions[s.stepId]).length;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12">
      <section aria-labelledby="pages-heading" className="min-w-0 animate-rise lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-2" style={{ animationDelay: "0.2s" }}>
        <h2 id="pages-heading" className={eyebrow}>
          The copy
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Pick a step to see its evidence <span className="bg-highlight px-1 text-foreground">highlighted</span>. Words read with low confidence are underlined in red.
        </p>
        <CopyPages detail={detail} highlight={highlight} />
      </section>

      <section aria-labelledby="marks-heading" className="min-w-0 animate-rise" style={{ animationDelay: "0.28s" }}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="marks-heading" className="font-display text-3xl">
            Marks, step by step
          </h2>
          <p role="status" className={cn("text-sm", waiting > 0 ? "text-redpen" : "text-muted-foreground")}>
            {waiting > 0 ? `${waiting} ${waiting === 1 ? "mark waits" : "marks wait"} for you` : "Nothing waits for you"}
          </p>
        </div>
        <div className="mt-6 grid gap-8">
          {rubric.questions.map((q) => {
            const qr = result.questions.find((r) => r.questionId === q.id);
            const answer = detail.answers.find((a) => a.questionId === q.id);
            return (
              <QuestionBlock
                key={q.id}
                q={q}
                qr={qr}
                answer={answer?.text}
                selected={selected}
                onSelect={setSelected}
                decisions={decisions}
                onDecide={decide}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}

function QuestionBlock({
  q,
  qr,
  answer,
  selected,
  onSelect,
  decisions,
  onDecide,
}: {
  q: Rq;
  qr: QuestionResult | undefined;
  answer: string | undefined;
  selected: string | undefined;
  onSelect: (stepId: string) => void;
  decisions: Record<string, Decided>;
  onDecide: (stepId: string, d: ReviewDecision) => void;
}) {
  const counted = qr?.counted ?? false;
  return (
    <article aria-labelledby={`q-${q.id}`} className={cn("border-t border-border pt-5", !counted && "opacity-75")}>
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className={eyebrow}>
            {QUESTION_KIND_LABEL[q.kind]} · {q.topic}
            {q.choiceGroup ? ` · OR choice ${q.choiceGroup}` : ""}
          </p>
          <h3 id={`q-${q.id}`} className="mt-1.5 text-[1.05rem] leading-snug font-semibold text-pretty">
            <span className="mr-2 font-mono text-sm">Q{q.number}</span>
            {q.text}
          </h3>
        </div>
        <p className="shrink-0 text-right tabular-nums" aria-label={qr && counted ? `${qr.marks} of ${q.maxMarks} marks` : `${q.maxMarks} marks`}>
          {qr && counted ? (
            <>
              <span className="text-xl font-semibold">{marksLabel(qr.marks)}</span>
              <span className="text-muted-foreground"> / {marksLabel(q.maxMarks)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">{marksLabel(q.maxMarks)} marks</span>
          )}
        </p>
      </header>

      {!qr || !qr.attempted ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Not attempted{q.choiceGroup ? ": the student answered the other side of this OR choice." : "."}
        </p>
      ) : (
        <>
          {!counted ? <p className="mt-3 text-sm text-muted-foreground">Not counted: the rubric counts the side of the OR choice answered first.</p> : null}
          {answer ? (
            <p className="mt-3 border-l-2 border-ink/30 pl-3 font-hand text-lg leading-snug whitespace-pre-line text-ink">{answer}</p>
          ) : null}
          <ol className="mt-4 grid gap-3">
            {q.steps.map((s) => {
              const sm = qr.steps.find((x) => x.stepId === s.id);
              return sm ? (
                <StepCard key={s.id} step={s} mark={sm} selected={selected === s.id} onSelect={() => onSelect(s.id)} decision={decisions[s.id]} onDecide={(d) => onDecide(s.id, d)} />
              ) : null;
            })}
          </ol>
          {qr.feedback ? (
            <p className="mt-4 text-sm">
              <span className={eyebrow}>Feedback for the student · AI worded · </span>
              <span className="text-ink">{qr.feedback}</span>
            </p>
          ) : null}
        </>
      )}
    </article>
  );
}

function StepCard({
  step,
  mark,
  selected,
  onSelect,
  decision,
  onDecide,
}: {
  step: Rs;
  mark: StepMark;
  selected: boolean;
  onSelect: () => void;
  decision: Decided | undefined;
  onDecide: (d: ReviewDecision) => void;
}) {
  const p = mark.proposal;
  const flagged = mark.flags.length > 0;
  const review = mark.review ?? decision;
  const needsYou = flagged && !review;

  return (
    <li
      className={cn(
        "border bg-card transition-colors",
        selected ? "border-gold-deep shadow-[inset_3px_0_0_var(--gold)] dark:border-gold" : needsYou ? "border-redpen/45" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5">
        <p className="min-w-0 text-[0.95rem] leading-snug">
          <span className="mr-2 font-mono text-[0.6rem] tracking-[0.14em] text-muted-foreground uppercase">{STEP_KIND_LABEL[step.kind]}</span>
          {step.description}
        </p>
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          className="inline-flex h-7 shrink-0 items-center gap-1 px-2 text-xs text-foreground/70 outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Eye className="size-3.5" aria-hidden="true" />
          {selected ? "Shown" : "Show"}
          <span className="sr-only"> evidence for: {step.description}</span>
        </button>
      </div>

      <dl className="grid gap-2.5 px-4 pt-3 pb-4 text-sm sm:grid-cols-[6.5rem_minmax(0,1fr)]">
        <dt className={cn(eyebrow, "pt-0.5 text-ink")}>AI suggests</dt>
        <dd className="min-w-0 text-ink">
          {VERDICT_LABEL[p.verdict]} · {marksLabel(p.marks)} · {p.confidence} confidence
          {p.evidence.type === "quote" ? (
            <span className="mt-1 block font-hand text-lg leading-snug">
              “<span className="bg-highlight px-0.5 text-foreground">{p.evidence.text}</span>”
            </span>
          ) : p.evidence.type === "region" ? (
            <span className="mt-1 block">Points at a drawing on page {p.evidence.page + 1}.</span>
          ) : (
            <span className="mt-1 block">No evidence given.</span>
          )}
          <span className="mt-1 block text-foreground/70">
            {p.reason}
            {p.mistake ? <> · {MISTAKE_LABEL[p.mistake]}</> : null}
          </span>
        </dd>

        <dt className={cn(eyebrow, "pt-0.5")}>Code decides</dt>
        <dd className="min-w-0">
          <span className="font-semibold tabular-nums">
            {marksLabel(mark.marks)} / {marksLabel(step.marks)}
          </span>
          <span className="text-muted-foreground"> · quote {mark.check.found ? "found in the answer" : "not found"}</span>
          {flagged ? (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {mark.flags.map((f) => (
                <span key={f} className="border border-redpen/50 px-1.5 py-0.5 font-mono text-[0.58rem] tracking-[0.1em] text-redpen uppercase">
                  {FLAG_LABEL[f]}
                </span>
              ))}
            </span>
          ) : null}
        </dd>

        {review ? (
          <>
            <dt className={cn(eyebrow, "pt-1 text-redpen")}>You</dt>
            <dd className="min-w-0 font-hand text-lg leading-snug text-redpen">
              {review.action === "approve" ? (
                <>Approved ✓</>
              ) : (
                <>Changed to {handMarks(review.marks ?? 0)}</>
              )}
              {review.note ? <span className="block text-base">“{review.note}”</span> : null}
              {"local" in review && !isLive ? (
                <span className="block font-sans text-xs text-muted-foreground">Demo: kept on this screen only. The API saves it and recomputes the total.</span>
              ) : null}
            </dd>
          </>
        ) : null}
      </dl>

      {needsYou ? <DecideBar step={step} mark={mark} onDecide={onDecide} /> : null}
    </li>
  );
}

function DecideBar({ step, mark, onDecide }: { step: Rs; mark: StepMark; onDecide: (d: ReviewDecision) => void }) {
  const id = useId();
  const [changing, setChanging] = useState(false);
  const [marks, setMarks] = useState(String(mark.marks));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const decide = (d: unknown) => {
    const parsed = ReviewDecision.safeParse(d);
    if (!parsed.success) {
      setError("Marks go up in halves, like 0.5 or 1.");
      return;
    }
    if (parsed.data.marks !== undefined && parsed.data.marks > step.marks) {
      setError(`This step is worth ${marksLabel(step.marks)}. Give ${marksLabel(step.marks)} or less.`);
      return;
    }
    if (parsed.data.marks !== undefined && !step.partialAllowed && parsed.data.marks !== 0 && parsed.data.marks !== step.marks) {
      setError(`This step is all or nothing: 0 or ${marksLabel(step.marks)}.`);
      return;
    }
    onDecide(parsed.data);
  };

  return (
    <div className="border-t border-dashed border-redpen/40 bg-redpen/[0.04] px-4 py-3">
      {!changing ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => decide({ action: "approve" })}
            className="inline-flex h-9 items-center gap-1.5 border border-redpen bg-redpen px-3 text-sm font-medium text-white outline-none transition-colors hover:bg-redpen/90 focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <Check className="size-4" aria-hidden="true" />
            Approve {marksLabel(mark.marks)}
          </button>
          <button
            type="button"
            onClick={() => setChanging(true)}
            className="inline-flex h-9 items-center gap-1.5 border border-redpen/50 px-3 text-sm text-redpen outline-none transition-colors hover:bg-redpen/10 focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <PenLine className="size-4" aria-hidden="true" />
            Change mark
          </button>
        </div>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            decide({ action: "override", marks: marks.trim() === "" ? undefined : Number(marks), note: note.trim() || undefined });
          }}
        >
          <div>
            <label htmlFor={`${id}-m`} className="text-xs font-semibold">
              Marks (of {marksLabel(step.marks)})
            </label>
            <input
              id={`${id}-m`}
              name="marks"
              type="number"
              inputMode="decimal"
              min={0}
              max={step.marks}
              step={0.5}
              value={marks}
              onChange={(e) => setMarks(e.target.value)}
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-e` : undefined}
              className="mt-1 h-9 w-full border border-input bg-background px-2.5 text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            />
          </div>
          <div>
            <label htmlFor={`${id}-n`} className="text-xs font-semibold">
              Note <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <input
              id={`${id}-n`}
              name="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoComplete="off"
              placeholder="Says it depends on current, not I²…"
              className="mt-1 h-9 w-full border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="inline-flex h-9 items-center bg-redpen px-3 text-sm font-medium text-white outline-none hover:bg-redpen/90 focus-visible:ring-2 focus-visible:ring-ring/60">
              Save mark
            </button>
            <button type="button" onClick={() => setChanging(false)} className="inline-flex h-9 items-center px-2.5 text-sm text-foreground/70 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60">
              Cancel
            </button>
          </div>
          {error ? (
            <p id={`${id}-e`} role="alert" className="text-sm text-redpen sm:col-span-3">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}
