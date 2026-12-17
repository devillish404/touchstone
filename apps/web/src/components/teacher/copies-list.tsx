"use client";

import { cn } from "@touchstone/ui/lib/utils";
import { ArrowRight, LoaderCircle, RotateCcw, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { uploadProblem } from "@/components/teacher/paper-upload";
import { api, problemText } from "@/lib/auth/client";
import { isLive } from "@/lib/config";
import { COPY_GROUPS, COPY_STATUS, groupCounts, marksLabel, type CopyGroup } from "@/lib/copy-status";
import type { CopySummary } from "@/lib/data";
import { copyHref } from "@/lib/routes";

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/**
 * Instructors can upload copies for students who handed in paper. Checked like the real upload, not sent:
 * the API needs to know whose copy each one is, and there's no class roster to pick from yet.
 * Until then students hand in their own copies (live mode says so).
 */
function UploadCopies() {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          const problems = files.map((f) => uploadProblem(f, "copy")).filter((p): p is string => p !== null);
          for (const p of problems) toast.error(p);
          const ok = files.length - problems.length;
          if (ok > 0) {
            toast(`${ok} ${ok === 1 ? "copy" : "copies"} checked, not uploaded`, {
              description: isLive
                ? "Uploading for a student needs a class roster, which isn't built yet. For now each student hands in their own copy from their desk."
                : "Demo: the files stay on your computer. Each PDF should start after the front page, so no name or roll number is uploaded.",
            });
          }
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="inline-flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <Upload className="size-4" aria-hidden="true" />
        Upload copies
      </button>
    </>
  );
}

/** Marks a failed copy again against the latest locked rubric. */
function RemarkButton({ row, className }: { row: CopySummary; className: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!isLive) {
          toast("Re-marking needs the live backend", { description: "The demo shows a synthetic class list for Quiz 1." });
          return;
        }
        setBusy(true);
        try {
          await api("remarkCopy", { params: { copyId: row.copy.id } });
          toast(`${row.copy.label} is being marked again`);
          router.refresh();
        } catch (e) {
          toast.error(`Couldn't re-mark ${row.copy.label}`, { description: problemText(e) });
        } finally {
          setBusy(false);
        }
      }}
      className={cn(className, "border border-border hover:bg-muted disabled:pointer-events-none disabled:opacity-60")}
    >
      {busy ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <RotateCcw className="size-3.5" aria-hidden="true" />}
      Re-mark<span className="sr-only"> {row.copy.label}</span>
    </button>
  );
}

function RowAction({ row, href }: { row: CopySummary; href: ReturnType<typeof copyHref> }) {
  const base =
    "inline-flex h-8 items-center gap-1.5 px-2.5 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60";
  const label = row.copy.label;
  switch (row.copy.status) {
    case "needs_review":
      return (
        <Link href={href} className={cn(base, "border border-redpen/50 text-redpen hover:bg-redpen/10")}>
          Review<span className="sr-only"> {label}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      );
    case "marked":
      return (
        <Link href={href} className={cn(base, "text-foreground/75 hover:bg-muted hover:text-foreground")}>
          Open<span className="sr-only"> {label}</span>
        </Link>
      );
    case "failed":
      return (
        <RemarkButton row={row} className={base} />
      );
    default:
      return null;
  }
}

/** The class list for one exam: every copy, where it stands, and what the instructor should do with it. */
export function CopiesList({
  copies,
  ownerId,
  joinCode,
  courseId,
  initialGroup = "all",
}: {
  copies: CopySummary[];
  ownerId: string;
  joinCode: string;
  courseId: string;
  /** From ?show= in the URL, so a filtered list can be linked to. */
  initialGroup?: CopyGroup | "all";
}) {
  const [group, setGroupState] = useState<CopyGroup | "all">(initialGroup);
  const setGroup = (g: CopyGroup | "all") => {
    setGroupState(g);
    const url = new URL(window.location.href);
    if (g === "all") url.searchParams.delete("show");
    else url.searchParams.set("show", g);
    window.history.replaceState(null, "", url);
  };
  const counts = groupCounts(copies);
  const shown = group === "all" ? copies : copies.filter((c) => COPY_STATUS[c.copy.status].group === group);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div role="group" aria-label="Show copies" className={cn("flex flex-wrap border border-border", copies.length === 0 && "hidden")}>
          {COPY_GROUPS.map((g) => {
            const active = g.key === group;
            const n = counts[g.key];
            return (
              <button
                key={g.key}
                type="button"
                aria-pressed={active}
                onClick={() => setGroup(g.key)}
                className={cn(
                  "-ml-px inline-flex h-9 items-center gap-2 border-l border-border px-3 text-sm outline-none transition-colors first:ml-0 first:border-l-0 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring/60",
                  active ? "bg-foreground text-background" : "hover:bg-muted",
                )}
              >
                {g.label}
                <span
                  className={cn(
                    "font-mono text-[0.68rem] tabular-nums",
                    active ? "text-background/75" : g.key === "review" && n > 0 ? "text-redpen" : "text-muted-foreground",
                  )}
                >
                  {n}
                </span>
              </button>
            );
          })}
        </div>
        <UploadCopies />
      </div>

      <div className="mt-5 border-t border-border">
        {copies.length === 0 ? (
          <div className="py-12 text-center">
            <p className="font-hand text-2xl text-redpen">No copies yet.</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Students upload their own after joining with the code{" "}
              <span translate="no" className="font-mono tracking-[0.15em] text-foreground">
                {joinCode}
              </span>
              . You can also upload copies for them.
            </p>
          </div>
        ) : shown.length === 0 ? (
          <p className="py-10 text-center font-hand text-xl text-foreground/60">Nothing here right now.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Copies for this exam{group === "all" ? "" : `, showing ${COPY_GROUPS.find((g) => g.key === group)?.label}`}</caption>
            <thead>
              <tr className="border-b border-border font-mono text-[0.6rem] tracking-[0.14em] text-muted-foreground uppercase">
                <th scope="col" className="py-2.5 pr-3 font-normal">
                  Copy
                </th>
                <th scope="col" className="py-2.5 pr-3 font-normal">
                  Status
                </th>
                <th scope="col" className="py-2.5 pr-3 text-right font-normal">
                  Marks
                </th>
                <th scope="col" className="hidden py-2.5 pr-3 pl-6 font-normal md:table-cell">
                  Uploaded
                </th>
                <th scope="col" className="py-2.5 text-right font-normal">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const s = COPY_STATUS[row.copy.status];
                const flagged = row.flaggedCount ?? 0;
                return (
                  <tr key={row.copy.id} className="border-b border-dashed border-border align-top last:border-solid">
                    <th scope="row" className="py-3.5 pr-3 font-normal">
                      <span translate="no" className="font-mono text-[0.82rem] font-medium tracking-wide whitespace-nowrap">
                        {row.copy.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {row.copy.pages.length > 0 ? `${row.copy.pages.length} ${row.copy.pages.length === 1 ? "page" : "pages"}` : "PDF"}
                      </span>
                    </th>
                    <td className="py-3.5 pr-3">
                      <span title={s.hint} className={cn("inline-block border px-1.5 py-0.5 font-mono text-[0.6rem] tracking-[0.12em] whitespace-nowrap uppercase", s.tone)}>
                        {s.label}
                      </span>
                      {row.copy.status === "failed" && row.copy.failReason ? (
                        <span className="mt-1.5 block max-w-[22rem] text-xs leading-snug text-muted-foreground">{row.copy.failReason}</span>
                      ) : null}
                    </td>
                    <td className="py-3.5 pr-3 text-right">
                      {row.total !== undefined && row.maxTotal !== undefined ? (
                        <>
                          <span className="tabular-nums">
                            <span className="text-base font-semibold">{marksLabel(row.total)}</span>
                            <span className="text-muted-foreground"> / {marksLabel(row.maxTotal)}</span>
                          </span>
                          {flagged > 0 ? (
                            <span className="block font-hand text-[0.95rem] leading-tight whitespace-nowrap text-redpen">
                              {flagged} flagged
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-muted-foreground" aria-label="Not marked yet">
                          —
                        </span>
                      )}
                    </td>
                    <td className="hidden py-3.5 pr-3 pl-6 text-foreground/80 md:table-cell">
                      <span className="whitespace-nowrap tabular-nums">{when.format(new Date(row.copy.uploadedAt))}</span>
                      <span className="block text-xs text-muted-foreground">by {row.copy.uploadedBy === ownerId ? "Instructor" : "Student"}</span>
                    </td>
                    <td className="py-3 text-right">
                      <RowAction row={row} href={copyHref(courseId, row.copy.examId, row.copy.id)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
