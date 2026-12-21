"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, LoaderCircle, Presentation } from "lucide-react";
import type { CoursePresentation, DeckTheme, PresentationBrief } from "@touchstone/shared";
import type { ApiResponse } from "@/lib/api/call";
import { api, problemText } from "@/lib/auth/client";
import { courseHref } from "@/lib/routes";
import { action, eyebrow, field, primary, Themes } from "./controls";
import { Materials } from "./materials";
import { VisualEditor, OpenVisual } from "./visual";
import type { VisualDeck } from "./project";
import { Editor } from "./editor";

type Desk = ApiResponse<"presentationDesk">;
export function PresentationDesk({ courseId, code, courseTitle }: { courseId: string; code: string; courseTitle: string }) {
  const [visual, setVisual] = useState<VisualDeck>();
  const [desk, setDesk] = useState<Desk>();
  const [prompt, setPrompt] = useState("");
  const [theme, setTheme] = useState<DeckTheme>("paper");
  const [count, setCount] = useState(6);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deck, setDeck] = useState<CoursePresentation>();
  const [refresh, setRefresh] = useState(0);
  const textarea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    api("presentationDesk", { params: { courseId } })
      .then((data) => {
        if (!active) return;
        // Keep @M numbers stable if a newly added source sorts earlier on the server.
        setDesk((previous) => {
          if (!previous) return data;
          const order = new Map(previous.materials.map((m, i) => [m.id, i]));
          const position = (id: string) => order.get(id) ?? previous.materials.length;
          return { ...data, materials: [...data.materials].sort((a, b) => position(a.id) - position(b.id)) };
        });
      })
      .catch((e) => {
        if (active) setError(problemText(e));
      });
    return () => {
      active = false;
    };
  }, [courseId, refresh]);

  const currentId = deck?.id;
  const waiting = deck?.status === "queued" || deck?.status === "generating";
  useEffect(() => {
    if (!waiting || !currentId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const presentationId = currentId;
    const poll = async () => {
      try {
        const latest = await api("getPresentation", { params: { courseId, presentationId } });
        if (!active) return;
        setDeck(latest);
        if (latest.status === "generating" || latest.status === "queued") timer = setTimeout(poll, 3200);
      } catch (e) {
        if (active) setError(problemText(e));
      }
    };
    timer = setTimeout(poll, 2200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [waiting, currentId, courseId]);

  const materials = (desk?.materials ?? []).flatMap((m, i) =>
    selected.includes(m.id) ? [{ tag: "M" + (i + 1), id: m.id }] : [],
  );
  function insert(tag: string) {
    const el = textarea.current!;
    const before = prompt.slice(0, el.selectionStart);
    const prefix = before + (before && !/\s$/.test(before) ? " " : "") + "@" + tag + " ";
    const next = prefix + prompt.slice(el.selectionEnd);
    if (next.length > 1800) return;
    setPrompt(next);
    el.focus();
    requestAnimationFrame(() => el.setSelectionRange(prefix.length, prefix.length));
  }

  function reuse(previous: CoursePresentation) {
    if (!desk) return;
    const renumber = new Map(
      previous.brief.materials.map((m) => [m.tag, desk.materials.findIndex((s) => s.id === m.id) + 1]),
    );
    setSelected(previous.brief.materials.filter((m) => renumber.get(m.tag)).map((m) => m.id));
    setPrompt(
      previous.brief.prompt.replace(/@(M\d+)\b/g, (_, tag) =>
        renumber.get(tag) ? "@M" + renumber.get(tag) : "[missing material]",
      ),
    );
    setCount(previous.brief.count);
    setTheme(previous.brief.theme);
    back();
  }
  async function open(presentationId?: string) {
    setError("");
    setBusy(true);
    try {
      const body: PresentationBrief = { prompt, count, theme, materials };
      const next = presentationId
        ? await api("getPresentation", { params: { courseId, presentationId } })
        : await api("createPresentation", { params: { courseId }, body });
      setDeck(next);
    } catch (e) {
      setError(problemText(e));
    } finally {
      setBusy(false);
    }
  }
  function back() {
    setDeck(undefined);
    setError("");
    setRefresh((value) => value + 1);
  }
  if (visual) return <VisualEditor initial={visual} onClose={() => setVisual(undefined)} />;
  if (deck?.status === "ready" && desk) return <Editor initial={deck} materials={desk.materials} onClose={back} />;
  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8">
      <Link href={courseHref(courseId)} className="inline-flex items-center gap-2 text-sm hover:underline">
        <ArrowLeft size={16} aria-hidden />
        {code} · {courseTitle}
      </Link>
      <header className="mt-7 mb-9">
        <h1 className="font-display text-4xl sm:text-5xl">Presentations</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Build a lecture from course materials, then edit and present it in class.
        </p>
        <div className="mt-3">
          <OpenVisual open={setVisual} onError={setError} />
        </div>
      </header>
      {error && (
        <div role="alert" className="mb-6 text-redpen">
          {error}{" "}
          {!desk && (
            <button className={action} onClick={back}>
              Retry
            </button>
          )}
        </div>
      )}
      {!desk && !error && <p role="status">Loading course materials…</p>}
      {deck && (
        <section className="margin-rule space-y-5 border border-border bg-card p-8 pl-12 [--margin:1.5rem]">
          <p className={eyebrow}>
            {deck.brief.count} slides · {deck.brief.materials.length} selected
          </p>
          <h2 className="font-display text-2xl wrap-anywhere">{deck.title}</h2>
          {waiting && !error && (
            <p role="status" className="flex items-center gap-2">
              <LoaderCircle className="motion-safe:animate-spin" aria-hidden size={18} />
              Drafting slides… You can reopen this presentation from the list.
            </p>
          )}
          {deck.error && (
            <p role="alert" className="text-redpen">
              {deck.error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {deck.status === "failed" && (
              <button type="button" className={primary} onClick={() => reuse(deck)}>
                Revise prompt
              </button>
            )}
            <button type="button" className={action} onClick={back}>
              Back to presentations
            </button>
          </div>
        </section>
      )}
      {desk && !deck && (
        <>
          <div className="grid items-start gap-9 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Materials
              courseId={courseId}
              materials={desk.materials}
              selected={selected}
              onSelect={setSelected}
              onAdd={(m) => {
                setDesk((old) => old && { ...old, materials: [...old.materials, m] });
                setSelected((ids) => (ids.length === 6 ? ids : [...ids, m.id]));
              }}
            />
            <form
              className="margin-rule min-w-0 space-y-6 border border-border bg-card py-6 pr-4 pl-7 [--margin:0.85rem] sm:py-8 sm:pr-8 sm:pl-12 sm:[--margin:1.5rem]"
              onSubmit={(e) => {
                e.preventDefault();
                void open();
              }}
            >
              <div>
                <label className="font-display text-2xl" htmlFor="brief">
                  What should the class learn?
                </label>
                <p className="my-2 text-sm text-muted-foreground" id="hint">
                  Click a reference to insert it at the cursor.
                </p>
                <div className="mb-3 flex flex-wrap gap-2">
                  {materials.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="max-w-full truncate border border-ink/40 px-2 py-1 text-sm text-ink hover:bg-ink/10"
                      onClick={() => insert(m.tag)}
                    >
                      @{m.tag} · {desk.materials.find((item) => item.id === m.id)?.title}
                    </button>
                  ))}
                </div>
                <textarea
                  id="brief"
                  name="prompt"
                  ref={textarea}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  required
                  rows={5}
                  maxLength={1800}
                  aria-describedby="hint"
                  placeholder="Explain @M1 with a worked example. Pause before the last step and ask the class to predict the result."
                  className={field + " bg-card text-lg"}
                />
              </div>
              <Themes value={theme} onChange={setTheme} />
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-border pt-5">
                <label className="flex items-center gap-3">
                  Slides
                  <select
                    aria-label="Slides"
                    name="count"
                    className={field}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                  >
                    {Array.from({ length: 11 }, (_, i) => (
                      <option key={i}>{i + 2}</option>
                    ))}
                  </select>
                </label>
                <button type="submit" disabled={busy || !materials.length || !prompt.trim()} className={primary}>
                  <Presentation size={18} aria-hidden />
                  {busy ? "Opening…" : "Generate slides"}
                </button>
              </div>
            </form>
          </div>
          <section className="mt-12">
            <h2 className="font-display text-2xl">Saved presentations</h2>
            {!desk.decks.length && <p className="mt-3 text-muted-foreground">Your first draft will appear here.</p>}
            <ul className="mt-4 divide-y divide-border border-t border-border">
              {desk.decks.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-4 py-4 text-left hover:bg-accent"
                    disabled={busy}
                    onClick={() => open(d.id)}
                  >
                    <span className="min-w-0 flex-1 wrap-anywhere">{d.title}</span>
                    <span className={eyebrow}>{d.status}</span>
                    <ArrowRight size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
