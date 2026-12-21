import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Play, Plus, Redo2, Undo2 } from "lucide-react";
import { projectZip, VisualDeck, type Layer } from "./project";
import { action, eyebrow, field, primary } from "./controls";
import { Stage, downloadDeck, usePlayer } from "./stage";

type Frame = { doc: VisualDeck; index: number; selected: number };
type Page = VisualDeck["pages"][number];
const name = (l: Layer) => (l.kind === "text" ? l.text : l.kind === "rect" ? "Rectangle" : l.file);
const numberField = field + " !p-1.5";
const maxBytes = 40 * 1024 * 1024;

export function OpenVisual({ open, onError }: { open: (d: VisualDeck) => void; onError: (s: string) => void }) {
  return (
    <label className={action + " cursor-pointer has-focus-visible:ring-2"}>
      Open visual project
      <input
        type="file"
        className="sr-only"
        accept=".json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > maxBytes) return onError("Choose a project under 40 MB.");
          try {
            open(VisualDeck.parse(JSON.parse(await file.text())));
          } catch {
            onError("Open a .touchstone.json project saved by the visual editor. PowerPoint files need conversion first.");
          }
        }}
      />
    </label>
  );
}

function saveFile(blob: Blob, file: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function downloadCopy(doc: VisualDeck) {
  // Exclude removed images, including images left behind by deleted slides.
  const media: VisualDeck["media"] = {};
  for (const p of doc.pages) for (const l of p.layers) if (l.kind === "image") media[l.file] = doc.media[l.file]!;
  return { ...doc, media };
}

export function VisualEditor({ initial, onClose }: { initial: VisualDeck; onClose?: () => void }) {
  const [state, set] = useState<Frame>({ doc: initial, index: 0, selected: -1 });
  const { doc, index, selected } = state;
  const [past, history] = useState<Frame[]>([]);
  const [future, redo] = useState<Frame[]>([]);
  const [saved, markSaved] = useState(initial);
  const [error, fail] = useState("");
  const [show, present] = useState("");

  const dirty = saved !== doc;
  const page = doc.pages[index]!;
  const { layers } = page;
  const item = layers[selected];
  const template = layers.filter((l) => l.layout);
  const firstText = layers.find((l) => l.kind === "text" && !l.layout);
  const ink = firstText?.kind === "text" ? firstText.color : "#000000";
  const drag = useRef<{ start: Frame; x: number; y: number; scale: number } | null>(null);
  const text = useRef<HTMLInputElement>(null);
  const player = usePlayer();
  const closeStage = useCallback(() => present(""), []);

  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function commit(next: Frame, previous = state) {
    history([...past.slice(-59), previous]);
    redo([]);
    set(next);
    fail("");
  }
  function change(layers: Layer[], selected = state.selected, media = doc.media) {
    if (layers.length > 1000) return fail("This slide has reached the limit of 1,000 objects.");
    commit({
      ...state,
      selected,
      doc: { ...doc, media, pages: doc.pages.map((p, i) => (i === index ? { ...p, layers } : p)) },
    });
  }
  function update(values: Partial<Layer>) {
    change(layers.map((l, i) => (i === selected ? ({ ...l, ...values } as Layer) : l)));
  }
  function add(l: Layer) {
    change([...layers, l], layers.length);
  }
  function reorder(to: number) {
    if (!item) return;
    const next = [...layers];
    next.splice(selected, 1);
    next.splice(to, 0, item);
    change(next, to);
  }
  function go(i: number) {
    set({ ...state, index: i, selected: -1 });
  }
  function pages(next: Page[], i: number) {
    commit({ doc: { ...doc, pages: next }, index: i, selected: -1 });
  }
  function insert(p: Page) {
    pages([...doc.pages.slice(0, index + 1), p, ...doc.pages.slice(index + 1)], index + 1);
  }
  function move(delta: number) {
    const next = [...doc.pages];
    next.splice(index, 1);
    next.splice(index + delta, 0, page);
    pages(next, index + delta);
  }
  function image(file: File) {
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 8 * 1024 * 1024)
      return fail("Choose a PNG or JPEG under 8 MB.");
    const reader = new FileReader();
    reader.onerror = () => fail("Could not read this file.");
    reader.onload = () => {
      const uri = String(reader.result);
      const img = new Image();
      img.onerror = () => fail("Could not open this image.");
      img.onload = () => {
        const w = Math.min(doc.width * 0.55, img.width, (doc.height * 0.7 * img.width) / img.height);
        const h = (w * img.height) / img.width;
        const key = crypto.randomUUID() + (file.type === "image/png" ? ".png" : ".jpg");
        const layer: Layer = { kind: "image", file: key, x: (doc.width - w) / 2, y: (doc.height - h) / 2, w, h };
        const media = { ...doc.media, [key]: uri };
        if (Object.values(media).reduce((n, s) => n + s.length, 0) > maxBytes - 1024 * 1024)
          return fail("The project would exceed 40 MB.");
        change([...layers, layer], layers.length, media);
      };
      img.src = uri;
    };
    reader.readAsDataURL(file);
  }
  function output(mode: "file" | "zip" | "play" | "html") {
    const result = VisualDeck.safeParse(downloadCopy(doc));
    if (!result.success) return fail("Check the slide content and object sizes before exporting.");
    const copy = result.data;
    if (mode === "file") {
      const data = new Blob([JSON.stringify(copy)], { type: "application/json" });
      if (data.size > maxBytes) return fail("This project exceeds 40 MB.");
      saveFile(data, "lecture.touchstone.json");
      markSaved(doc);
    } else if (mode === "zip") saveFile(projectZip(copy), "presenter.zip");
    else {
      const json = JSON.stringify({ visual: copy }).replaceAll("<", "\\u003c");
      const html = player.html.replace("__LECTURE_DOCUMENT__", () => json);
      if (mode === "play") present(html);
      else downloadDeck(html, doc.title);
    }
  }
  function numeric(label: string, n: number, key: "x" | "y" | "w" | "h" | "size" | "weight") {
    const min = ["x", "y"].includes(key) ? -16000 : 0.01;
    return (
      <label>
        {label}
        <input
          type="number"
          step="any"
          className={numberField}
          value={Math.round(n * 100) / 100}
          min={min}
          max="16000"
          onChange={(e) => update({ [key]: Math.max(min, Math.min(16000, Number(e.target.value))) })}
        />
      </label>
    );
  }
  const discard = () => !dirty || window.confirm("Discard unsaved changes to this visual project?");
  return (
    <main id="main" className="mx-auto max-w-[112rem] px-4 pt-5 pb-16 sm:px-7">
      <header className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
        {onClose ? (
          <button
            className={action}
            onClick={() => {
              if (discard()) onClose();
            }}
          >
            <ArrowLeft size={15} /> Back
          </button>
        ) : (
          <OpenVisual
            onError={fail}
            open={(d) => {
              if (discard()) {
                set({ doc: d, index: 0, selected: -1 });
                history([]);
                redo([]);
                markSaved(d);
              }
            }}
          />
        )}
        <h1 className="min-w-40 flex-1 font-display text-2xl wrap-anywhere">{doc.title}</h1>
        <button
          className={action}
          disabled={!past.length}
          aria-label="Undo"
          onClick={() => {
            set(past.at(-1)!);
            history(past.slice(0, -1));
            redo([state, ...future]);
          }}
        >
          <Undo2 size={16} />
        </button>
        <button
          className={action}
          disabled={!future.length}
          aria-label="Redo"
          onClick={() => {
            set(future[0]!);
            redo(future.slice(1));
            history([...past, state]);
          }}
        >
          <Redo2 size={16} />
        </button>
        <button className={action} onClick={() => output("file")}>
          Save project
        </button>
        <button className={action} onClick={() => output("zip")}>
          Presenter.js ZIP
        </button>
        <button className={action} disabled={!player.html} onClick={() => output("html")}>
          Download HTML
        </button>
        <button className={primary} disabled={!player.html} onClick={() => output("play")}>
          <Play size={14} />
          Present
        </button>
      </header>
      <div className="flex flex-wrap items-center gap-2 py-3">
        <button
          className={action}
          onClick={() =>
            add({
              kind: "text",
              x: doc.width * 0.15,
              y: doc.height * 0.3,
              font: "Arial",
              size: 42,
              bold: false,
              italic: false,
              color: ink,
              text: "New text",
            })
          }
        >
          <Plus size={14} /> Text
        </button>
        <button
          className={action}
          onClick={() =>
            add({
              kind: "rect",
              x: doc.width * 0.15,
              y: doc.height * 0.4,
              w: doc.width * 0.25,
              h: doc.height * 0.15,
              color: ink,
            })
          }
        >
          Rectangle
        </button>
        <label className={action + " cursor-pointer has-focus-visible:ring-2"}>
          Image
          <input
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png"
            onChange={(e) => {
              if (e.target.files?.[0]) image(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button
          className={action}
          disabled={doc.pages.length >= 200}
          onClick={() => insert({ title: "New slide", notes: "", layers: [] })}
        >
          Add slide
        </button>
        <button className={action} disabled={doc.pages.length >= 200} onClick={() => insert({ ...page })}>
          Duplicate slide
        </button>
        {template.length > 0 && (
          <button
            className={action}
            disabled={doc.pages.length >= 200}
            onClick={() => insert({ title: "New slide", notes: "", layers: template })}
          >
            Add with layout
          </button>
        )}
        <p role="status" className="ml-auto text-sm text-muted-foreground">
          {dirty ? "Unsaved changes. " : ""}Visual edits are local. Save a project file to reopen them.
        </p>
      </div>
      {(error || player.error) && (
        <p role="alert" className="text-redpen">
          {error || "The presentation player could not load."}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[11rem_minmax(0,1fr)_16rem]">
        <nav aria-label="Slides" className="min-w-0">
          <p className={eyebrow}>
            Slide {index + 1} of {doc.pages.length}
          </p>
          <div className="mt-2 flex gap-1 overflow-auto p-1 lg:max-h-[70svh] lg:flex-col">
            {doc.pages.map((p, i) => (
              <button
                key={i}
                aria-current={index === i ? "page" : undefined}
                onClick={() => go(i)}
                className={
                  "flex w-40 shrink-0 items-baseline gap-2 border px-2 py-3 text-left text-sm hover:bg-accent " +
                  (index === i ? "border-redpen bg-card" : "border-transparent")
                }
              >
                <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
                <span className="line-clamp-2 wrap-anywhere">{p.title}</span>
              </button>
            ))}
          </div>
        </nav>
        <section className="min-w-0">
          <svg
            viewBox={`0 0 ${doc.width} ${doc.height}`}
            aria-label="Slide canvas"
            style={{ backgroundColor: doc.background }}
            className="block w-full touch-none border border-border shadow-sm select-none"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) set({ ...state, selected: -1 });
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              const { start } = d;
              const l = start.doc.pages[start.index]!.layers[start.selected]!;
              const x = Math.round(l.x + (e.clientX - d.x) * d.scale),
                y = Math.round(l.y + (e.clientY - d.y) * d.scale);
              if (x === Math.round(l.x) && y === Math.round(l.y) && doc === start.doc) return;
              const moved = {
                ...l,
                x: Math.max(0, Math.min(doc.width - 5, x)),
                y: Math.max(0, Math.min(doc.height - 5, y)),
              };
              set({
                ...start,
                doc: {
                  ...doc,
                  pages: doc.pages.map((p, i) =>
                    i === index ? { ...p, layers: layers.map((v, j) => (j === start.selected ? moved : v)) } : p,
                  ),
                },
              });
            }}
            onLostPointerCapture={() => {
              const d = drag.current;
              drag.current = null;
              if (d && state.doc !== d.start.doc) commit(state, d.start);
            }}
          >
            {layers.map((l, i) => (
              <g
                key={i}
                className={
                  "cursor-move hover:outline hover:outline-ink " + (selected === i ? "outline-2 outline-redpen" : "")
                }
                onDoubleClick={() => {
                  text.current?.focus();
                  text.current?.select();
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || drag.current) return;
                  const svg = e.currentTarget.ownerSVGElement!;
                  svg.setPointerCapture(e.pointerId);
                  const start = { ...state, selected: i };
                  set(start);
                  drag.current = { start, x: e.clientX, y: e.clientY, scale: doc.width / svg.getBoundingClientRect().width };
                }}
              >
                {l.kind === "rect" ? (
                  <rect x={l.x} y={l.y} width={l.w} height={l.h} fill={l.color} stroke={l.stroke} strokeWidth={l.weight} />
                ) : l.kind === "image" ? (
                  <image x={l.x} y={l.y} width={l.w} height={l.h} preserveAspectRatio="none" href={doc.media[l.file]} />
                ) : (
                  <text
                    x={l.x}
                    y={l.y + l.size * 0.92}
                    style={{
                      whiteSpace: "pre",
                      fontFamily: l.font,
                      fontSize: l.size,
                      fontWeight: l.bold ? 700 : 400,
                      fontStyle: l.italic ? "italic" : "normal",
                      letterSpacing: ((l.spacing ?? 1) - 1) * l.size,
                    }}
                    fill={l.color}
                  >
                    {l.text}
                  </text>
                )}
              </g>
            ))}
          </svg>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={action} disabled={!index} onClick={() => move(-1)}>
              Move earlier
            </button>
            <button className={action} disabled={index === doc.pages.length - 1} onClick={() => move(1)}>
              Move later
            </button>
            <button
              className={action}
              disabled={doc.pages.length === 1}
              onClick={() =>
                pages(
                  doc.pages.filter((_, i) => index !== i),
                  Math.max(0, index - 1),
                )
              }
            >
              Remove slide
            </button>
          </div>
          <label className="mt-4 block text-sm">
            Speaker notes
            <textarea
              className={field}
              rows={2}
              maxLength={10000}
              value={page.notes}
              onChange={(e) =>
                commit({
                  ...state,
                  doc: { ...doc, pages: doc.pages.map((p, i) => (i === index ? { ...p, notes: e.target.value } : p)) },
                })
              }
            />
          </label>
        </section>
        <aside className="grid min-w-0 gap-3 border-t border-border pt-3 text-sm">
          <label>
            Layers
            <select className={field} value={selected} onChange={(e) => set({ ...state, selected: Number(e.target.value) })}>
              <option value={-1}>Slide properties</option>
              {layers
                .map((l, i) => (
                  <option value={i} key={i}>
                    {i + 1}. {name(l).slice(0, 50)}
                  </option>
                ))
                .reverse()}
            </select>
          </label>
          {item ? (
            <>
              {item.kind === "text" && (
                <>
                  <label>
                    Text
                    <input
                      ref={text}
                      className={field}
                      value={item.text}
                      maxLength={5000}
                      onChange={(e) =>
                        update({
                          text: e.target.value,
                          link:
                            /^https?:\/\/\S+$/i.test(e.target.value) && URL.canParse(e.target.value)
                              ? e.target.value
                              : undefined,
                        })
                      }
                    />
                  </label>
                  <button
                    className={action}
                    disabled={item.text.length > 4998 && !item.text.startsWith("• ")}
                    onClick={() => update({ text: item.text.startsWith("• ") ? item.text.slice(2) : "• " + item.text })}
                  >
                    {item.text.startsWith("• ") ? "Remove bullet" : "Add bullet"}
                  </button>
                  <label>
                    Font
                    <input
                      className={field}
                      value={item.font}
                      maxLength={120}
                      list="fonts"
                      onChange={(e) => update({ font: e.target.value })}
                    />
                  </label>
                  <datalist id="fonts">
                    {["Arial", "Calibri", "Times New Roman", "Georgia", "Verdana", "monospace"].map((f) => (
                      <option value={f} key={f} />
                    ))}
                  </datalist>
                  <div className="flex items-end gap-1">
                    {numeric("Size", item.size, "size")}
                    <button
                      className={action + " font-bold aria-pressed:border-ink"}
                      aria-label="Bold"
                      aria-pressed={item.bold}
                      onClick={() => update({ bold: !item.bold })}
                    >
                      B
                    </button>
                    <button
                      className={action + " italic aria-pressed:border-ink"}
                      aria-label="Italic"
                      aria-pressed={item.italic}
                      onClick={() => update({ italic: !item.italic })}
                    >
                      I
                    </button>
                  </div>
                </>
              )}
              {item.kind !== "image" && (
                <label className="flex items-center justify-between">
                  Colour
                  <input type="color" value={item.color} onChange={(e) => update({ color: e.target.value })} />
                </label>
              )}
              <div className="grid grid-cols-2 gap-2">
                {numeric("Left", item.x, "x")}
                {numeric("Top", item.y, "y")}
                {item.kind !== "text" && (
                  <>
                    {numeric("Width", item.w, "w")}
                    {numeric("Height", item.h, "h")}
                  </>
                )}
                {item.kind === "rect" && (
                  <>
                    <label>
                      Border
                      <input
                        className="block"
                        type="color"
                        value={item.stroke ?? item.color}
                        onChange={(e) => update({ stroke: e.target.value, weight: item.weight ?? 2 })}
                      />
                    </label>
                    {numeric("Thickness", item.weight ?? 0, "weight")}
                  </>
                )}
              </div>
              <label>
                <input type="checkbox" checked={!!item.layout} onChange={(e) => update({ layout: e.target.checked })} />{" "}
                Include in new slides with this layout
              </label>
              <label>
                Reveal on click
                <input
                  className={numberField}
                  type="number"
                  min={0}
                  max={100}
                  value={item.step ?? 0}
                  onChange={(e) => update({ step: Math.min(100, Math.max(0, Math.floor(+e.target.value))) || undefined })}
                />
                <span className="text-xs text-muted-foreground">Use 0 to show it from the start.</span>
              </label>
              <div className="flex flex-wrap gap-1">
                <button className={action} onClick={() => reorder(layers.length - 1)}>
                  To front
                </button>
                <button className={action} onClick={() => reorder(0)}>
                  To back
                </button>
                <button className={action} onClick={() => add({ ...item, x: item.x + 15, y: item.y + 15 })}>
                  Duplicate
                </button>
                <button
                  className={action}
                  onClick={() =>
                    change(
                      layers.filter((_, i) => i !== selected),
                      -1,
                    )
                  }
                >
                  Delete
                </button>
              </div>
            </>
          ) : (
            <>
              <label>
                Slide name
                <input
                  className={field}
                  value={page.title}
                  maxLength={300}
                  onChange={(e) =>
                    pages(
                      doc.pages.map((p, i) => (i === index ? { ...p, title: e.target.value } : p)),
                      index,
                    )
                  }
                />
              </label>
              <label className="flex items-center justify-between">
                Deck background
                <input
                  type="color"
                  value={doc.background}
                  onChange={(e) => commit({ ...state, doc: { ...doc, background: e.target.value } })}
                />
              </label>
              <p className="text-muted-foreground">
                Drag an object to move it. Double-click a line to edit its text. Use Layers to reach objects behind other
                objects.
              </p>
              <p className="text-muted-foreground">
                For the full Presenter.js tools, extract the ZIP and follow its README.
              </p>
            </>
          )}
        </aside>
      </div>
      {show && <Stage doc={show} onClose={closeStage} />}
    </main>
  );
}
