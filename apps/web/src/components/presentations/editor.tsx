import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Download,
  Play,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  DeckTheme,
  Lecture,
  SlideLayout,
  type CoursePresentation,
  type LectureSlide,
  type Material,
} from "@touchstone/shared";
import { api, problemText } from "@/lib/auth/client";
import { action, eyebrow, field, names, primary } from "./controls";
import { VisualEditor } from "./visual";
import { VisualDeck } from "./project";
import { layoutLecture } from "../../../presenter/layout.js";
import { Stage, downloadDeck, playerDocument, usePlayer } from "./stage";

const layouts = { title: "Title", points: "Key points", steps: "Reveal step by step", question: "Question and answer" };
type Snapshot = { lecture: Lecture; theme: DeckTheme; index: number };
function Tool({
  label,
  run,
  disabled = false,
  children,
}: {
  label: string;
  run: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" title={label} aria-label={label} onClick={run} disabled={disabled} className={action + " px-2.5"}>
      {children}
    </button>
  );
}

export function Editor({
  initial,
  materials,
  onClose,
}: {
  initial: CoursePresentation;
  materials: Material[];
  onClose: () => void;
}) {
  const [visual, setVisual] = useState<VisualDeck>();
  const [saved, setSaved] = useState(initial);
  const [state, setState] = useState<Snapshot>({ lecture: initial.lecture!, index: 0, theme: initial.brief.theme });
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);
  const closeStage = useCallback(() => setShow(false), []);
  const player = usePlayer();
  const { lecture, index, theme } = state;
  const { slides } = lecture;
  const slide = slides[index]!;
  const dirty = JSON.stringify(lecture) !== JSON.stringify(saved.lecture) || theme !== saved.brief.theme;
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!player.html) return;
    const t = setTimeout(
      () => setPreview(playerDocument(player.html, { title: lecture.title, slides: [slide] }, theme, true, index)),
      180,
    );
    return () => clearTimeout(t);
  }, [player.html, lecture.title, slide, theme, index]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function change(next: Partial<Snapshot>) {
    setPast((history) => [...history.slice(-79), state]);
    setFuture([]);
    setState({ ...state, ...next });
    setError("");
  }
  function undo() {
    if (!past.length) return;
    setFuture([state, ...future]);
    setState(past[past.length - 1]!);
    setPast(past.slice(0, -1));
  }
  function redo() {
    if (!future.length) return;
    setPast([...past, state]);
    setState(future[0]!);
    setFuture(future.slice(1));
  }
  function updateSlides(next: LectureSlide[], position = index) {
    change({ lecture: { ...lecture, slides: next }, index: position });
  }
  function update(values: Partial<LectureSlide>) {
    updateSlides(slides.map((s, i) => (i === index ? { ...s, ...values } : s)));
  }
  function insert(s: LectureSlide) {
    updateSlides([...slides.slice(0, index + 1), s, ...slides.slice(index + 1)], index + 1);
  }
  function move(offset: number) {
    const next = [...slides];
    next.splice(index, 1);
    next.splice(index + offset, 0, slide);
    updateSlides(next, index + offset);
  }
  function valid() {
    const result = Lecture.safeParse(lecture);
    if (result.success) return result.data;
    const [root, position] = result.error.issues[0]!.path;
    if (root === "slides" && typeof position === "number") {
      setState({ ...state, index: position });
      setError("Complete the heading and each line on slide " + (position + 1) + ".");
    } else setError("Give the presentation a title.");
  }
  async function save() {
    const checked = valid();
    if (!checked) return;
    setBusy(true);
    setError("");
    try {
      const deck = await api("editPresentation", {
        params: { courseId: saved.courseId, presentationId: saved.id },
        body: { lecture: checked, theme, revision: saved.revision },
      });
      setSaved(deck);
      setState((current) => (current.lecture === lecture ? { ...current, lecture: deck.lecture! } : current));
    } catch (e) {
      setError(problemText(e));
    } finally {
      setBusy(false);
    }
  }
  if (visual) return <VisualEditor initial={visual} onClose={() => setVisual(undefined)} />;
  const canAdd = slides.length < 40;
  const full = playerDocument(player.html, lecture, theme);
  return (
    <main id="main" className="mx-auto max-w-[100rem] px-4 pt-6 pb-16 sm:px-8">
      <button
        className="inline-flex items-center gap-2 text-sm hover:underline"
        onClick={() => {
          if (!dirty || window.confirm("Discard the unsaved edits to this presentation?")) onClose();
        }}
      >
        <ArrowLeft size={15} aria-hidden />
        Presentations
      </button>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-b border-border pb-5">
        <input
          aria-label="Presentation title"
          className="min-w-0 basis-full border-b border-transparent bg-transparent font-display text-2xl hover:border-border focus-visible:border-ink lg:flex-1"
          value={lecture.title}
          maxLength={100}
          onChange={(e) => change({ lecture: { ...lecture, title: e.target.value } })}
        />
        <span role="status" className="text-sm text-muted-foreground">
          {busy ? "Saving…" : dirty ? "Unsaved edits" : "Saved"}
        </span>
        <div className="flex flex-wrap gap-1.5">
          <Tool label="Undo" run={undo} disabled={!past.length}>
            <Undo2 size={16} />
          </Tool>
          <Tool label="Redo" run={redo} disabled={!future.length}>
            <Redo2 size={16} />
          </Tool>
          <button className={action} disabled={!dirty || busy} onClick={save}>
            Save
          </button>
          <button
            className={action}
            onClick={() => {
              const checked = valid();
              if (checked) setVisual(VisualDeck.parse(layoutLecture(checked, theme)));
            }}
          >
            Edit visual copy
          </button>
          <Tool
            label="Download interactive HTML with speaker notes"
            disabled={!player.html}
            run={() => {
              if (valid()) downloadDeck(full, lecture.title);
            }}
          >
            <Download size={16} />
          </Tool>
          <button
            className={primary}
            disabled={!player.html}
            onClick={() => {
              if (valid()) setShow(true);
            }}
          >
            <Play size={15} aria-hidden />
            Present
          </button>
        </div>
      </div>
      {(error || player.error) && (
        <p role="alert" className="mt-3 text-redpen">
          {error || "Could not load Presenter.js. Save your work and reload the page."}
        </p>
      )}
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[12rem_minmax(0,1fr)_21rem] lg:grid-cols-[minmax(0,1fr)_20rem]">
        <nav aria-label="Slides" className="min-w-0 lg:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className={eyebrow}>Slides · {slides.length}</h2>
            <button
              className={action}
              disabled={!canAdd}
              onClick={() =>
                insert({ layout: "points", title: "New slide", points: ["Add a point"], notes: "", source: slide.source })
              }
            >
              <Plus size={15} aria-hidden />
              Add slide
            </button>
          </div>
          <ol className="mt-3 flex gap-2 overflow-auto p-1 xl:max-h-[65svh] xl:flex-col">
            {slides.map((s, i) => (
              <li key={i} className="shrink-0">
                <button
                  className={
                    "flex w-44 gap-2 border p-3 text-left text-sm xl:w-full " +
                    (i === index ? "border-redpen bg-card" : "border-border hover:bg-accent")
                  }
                  aria-current={index === i ? "step" : undefined}
                  onClick={() => setState({ ...state, index: i })}
                >
                  <span className="font-mono text-xs text-redpen">{String(i + 1).padStart(2, "0")}</span>
                  <span className="line-clamp-2 wrap-anywhere">{s.title || "Untitled"}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <section aria-label="Slide preview" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Slide theme"
              className={action}
              value={theme}
              onChange={(e) => change({ theme: DeckTheme.parse(e.target.value) })}
            >
              {DeckTheme.options.map((t) => (
                <option key={t} value={t}>
                  {names[t]}
                </option>
              ))}
            </select>
            <div className="flex gap-1">
              <Tool label="Move slide earlier" disabled={!index} run={() => move(-1)}>
                <ArrowUp size={16} />
              </Tool>
              <Tool label="Move slide later" disabled={index === slides.length - 1} run={() => move(1)}>
                <ArrowDown size={16} />
              </Tool>
              <Tool label="Duplicate slide" disabled={!canAdd} run={() => insert(slide)}>
                <Copy size={16} />
              </Tool>
              <Tool
                label="Delete slide"
                disabled={slides.length === 1}
                run={() =>
                  updateSlides(
                    slides.filter((_, i) => i !== index),
                    Math.max(0, index - 1),
                  )
                }
              >
                <Trash2 size={16} />
              </Tool>
            </div>
          </div>
          <iframe
            className="pointer-events-none aspect-video w-full border border-border bg-card"
            title={"Preview of slide " + (index + 1)}
            tabIndex={-1}
            sandbox="allow-scripts"
            srcDoc={preview}
          />
          <p className="mt-2 text-sm text-muted-foreground">
            Slide {index + 1} of {slides.length} · {layouts[slide.layout]}
            {["steps", "question"].includes(slide.layout) ? ". Present to reveal one line at a time." : ""}
          </p>
          <label className="mt-5 block">
            Speaker notes
            <textarea
              value={slide.notes}
              rows={4}
              maxLength={750}
              className={field + " mt-1"}
              onChange={(e) => update({ notes: e.target.value })}
            />
          </label>
          <p className="mt-1 text-sm text-muted-foreground">
            The HTML download includes speaker notes. Remove private notes before sharing.
          </p>
        </section>
        <section aria-label="Edit slide" className="grid min-w-0 gap-3 border border-border bg-card p-4">
          <label>
            Layout
            <select
              value={slide.layout}
              className={field}
              onChange={(e) => update({ layout: SlideLayout.parse(e.target.value) })}
            >
              {SlideLayout.options.map((l) => (
                <option key={l} value={l}>
                  {layouts[l]}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Heading formatting">
            {(
              [
                ["bold", "Bold", Bold],
                ["italic", "Italic", Italic],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                className={action + " aria-pressed:!bg-primary aria-pressed:!text-primary-foreground"}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={!!slide[key]}
                onClick={() => update({ [key]: !slide[key] })}
              >
                <Icon size={15} aria-hidden />
              </button>
            ))}
            {(
              [
                ["left", AlignLeft],
                ["center", AlignCenter],
                ["right", AlignRight],
              ] as const
            ).map(([alignment, Icon]) => (
              <button
                key={alignment}
                className={action + " aria-pressed:!bg-primary aria-pressed:!text-primary-foreground"}
                type="button"
                title={"Align " + alignment}
                aria-label={"Align " + alignment}
                aria-pressed={(slide.alignment ?? "left") === alignment}
                onClick={() => update({ alignment })}
              >
                <Icon size={15} aria-hidden />
              </button>
            ))}
          </div>
          <label>
            {slide.layout === "question" ? "Question" : "Slide heading"}
            <textarea
              rows={2}
              value={slide.title}
              maxLength={90}
              className={field}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <fieldset className="min-w-0 space-y-2">
            <legend>{slide.layout === "question" ? "Answer and explanation" : "Slide text"}</legend>
            {slide.points.map((line, i) => (
              <div key={i} className="flex items-start gap-1">
                <textarea
                  aria-label={"Line " + (i + 1)}
                  className={field}
                  rows={2}
                  maxLength={150}
                  value={line}
                  onChange={(e) => update({ points: slide.points.map((p, j) => (i === j ? e.target.value : p)) })}
                />
                <Tool
                  label={"Remove line " + (i + 1)}
                  run={() => update({ points: slide.points.filter((_, j) => j !== i) })}
                  disabled={slide.points.length === 1}
                >
                  <Trash2 size={14} />
                </Tool>
              </div>
            ))}
            {slide.points.length < 4 && (
              <button className={action} onClick={() => update({ points: [...slide.points, ""] })}>
                Add line
              </button>
            )}
          </fieldset>
          <label>
            Source
            <select value={slide.source} className={field} onChange={(e) => update({ source: e.target.value })}>
              {saved.brief.materials.map((m) => (
                <option key={m.tag} value={m.tag}>
                  @{m.tag} · {materials.find((s) => s.id === m.id)?.title ?? "Course material"}
                </option>
              ))}
            </select>
          </label>
        </section>
      </div>
      {show && <Stage doc={full} onClose={closeStage} />}
    </main>
  );
}
