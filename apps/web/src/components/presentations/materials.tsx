import { useRef, useState } from "react";
import { FileText, Plus, Upload } from "lucide-react";
import type { Material } from "@touchstone/shared";
import { api, problemText } from "@/lib/auth/client";
import { action, eyebrow, field, primary } from "./controls";

export function Materials({
  courseId,
  materials,
  selected,
  onSelect,
  onAdd,
}: {
  courseId: string;
  materials: Material[];
  selected: string[];
  onSelect: (ids: string[]) => void;
  onAdd: (source: Material) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  async function add(input: File | FormData) {
    setBusy(true);
    setError("");
    try {
      const params = { courseId };
      if (input instanceof File) {
        if (input.size > 10 * 1024 * 1024 || !input.size) throw new Error("Choose a non-empty PDF up to 10 MB.");
        const link = await api("materialUpload", { params, body: { sizeBytes: input.size } });
        const result = await fetch(link.uploadUrl, { method: "PUT", body: input, headers: { "content-type": "application/pdf" } });
        if (!result.ok) throw new Error("Upload failed. Choose the file to retry.");
        onAdd(await api("addMaterial", { params, body: { kind: "pdf", key: link.key, title: input.name.slice(0, 240) } }));
      } else {
        onAdd(
          await api("addMaterial", {
            params,
            body: { kind: "notes", title: String(input.get("title")), text: String(input.get("notes")) },
          }),
        );
        setAdding(false);
      }
    } catch (err) {
      setError(problemText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="sources" className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="sources" className="font-display text-2xl">
          Course materials
        </h2>
        <span className={eyebrow}>{selected.length} of 6</span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Select notes, exam papers or rubrics. Only the selected materials go to the model.
      </p>
      <div className="mt-4 max-h-80 divide-y divide-border overflow-y-auto border-y border-border">
        {!materials.length && <p className="py-6 text-muted-foreground">Add a PDF or paste notes to begin.</p>}
        {materials.map((m, i) => {
          const checked = selected.includes(m.id);
          return (
            <label key={m.id} className="flex cursor-pointer items-center gap-3 py-3 hover:bg-accent/50">
              <input
                type="checkbox"
                checked={checked}
                disabled={!checked && selected.length >= 6}
                className="size-4 shrink-0 accent-ink"
                onChange={() => onSelect(checked ? selected.filter((s) => s !== m.id) : [...selected, m.id])}
              />
              <span className="min-w-0 flex-1 wrap-anywhere">{m.title}</span>
              <span className="font-mono text-xs text-ink">@M{i + 1}</span>
            </label>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <input
          type="file"
          ref={file}
          className="hidden"
          aria-label="Course PDF"
          accept="application/pdf,.pdf"
          onChange={(e) => {
            const pdf = e.target.files?.[0];
            if (pdf) void add(pdf);
            e.target.value = "";
          }}
        />
        <button type="button" className={action} disabled={busy} onClick={() => file.current?.click()}>
          <Upload size={16} aria-hidden />
          Upload PDF
        </button>
        <button type="button" className={action} disabled={busy} aria-expanded={adding} onClick={() => setAdding(!adding)}>
          <Plus size={16} aria-hidden />
          Add notes
        </button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Up to 10 MB per PDF and 8 pages across selected PDFs. Notes and rubrics can total 20,000 characters.
      </p>
      {adding && (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void add(new FormData(e.currentTarget));
          }}
        >
          <label>
            Material title
            <input name="title" required maxLength={240} className={field} />
          </label>
          <label>
            Lecture notes
            <textarea rows={6} name="notes" required maxLength={20000} className={field} />
          </label>
          <button className={primary} disabled={busy}>
            <FileText size={16} aria-hidden />
            Save to course
          </button>
        </form>
      )}
      {busy && <p role="status">Adding material…</p>}
      {error && (
        <p className="mt-2 text-redpen" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
