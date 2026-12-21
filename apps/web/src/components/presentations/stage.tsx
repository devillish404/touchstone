import { useEffect, useRef, useState } from "react";
import type { DeckTheme, Lecture } from "@touchstone/shared";
import { ArrowLeft, ArrowRight, Maximize, X } from "lucide-react";
import { action } from "./controls";

export function usePlayer() {
  const [html, setHtml] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/presenter/player.html", { signal: controller.signal })
      .then(async (res) => {
        const text = await res.text();
        if (!res.ok || !text.includes("__LECTURE_DOCUMENT__")) throw new Error();
        setHtml(text);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, []);
  return { html, error };
}

// Keep user and model text inside a JSON data block, including literal HTML and replacement tokens.
export function playerDocument(html: string, lecture: Lecture, theme: DeckTheme, preview = false, position = 0) {
  const json = JSON.stringify({ lecture, theme, preview, position }).replaceAll("<", "\\u003c");
  return html.replace("__LECTURE_DOCUMENT__", () => json);
}

export function downloadDeck(doc: string, title: string) {
  const url = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download =
    title
      .replace(/[^\p{L}\p{N} -]/gu, "")
      .trim()
      .slice(0, 80) + ".html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function Stage({ doc, onClose }: { doc: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const move = (dir: "advance" | "back") => frame.current?.contentWindow?.postMessage(dir, "*");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const receive = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data === "exit") onClose();
    };
    window.addEventListener("message", receive);
    return () => {
      window.removeEventListener("message", receive);
      node.close();
    };
  }, [onClose]);
  return (
    <dialog
      ref={dialog}
      aria-label="Slide show"
      onCancel={onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          move(e.key === "ArrowRight" ? "advance" : "back");
        }
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overscroll-contain bg-basalt p-0"
    >
      <div className="flex h-full flex-col">
        <iframe
          ref={frame}
          title="Interactive presentation"
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          srcDoc={doc}
          className="min-h-0 w-full flex-1 border-0"
          onLoad={() => frame.current?.focus()}
        />
        <div className="flex flex-wrap items-center justify-center gap-2 bg-background p-2 text-foreground">
          <button className={action} onClick={() => move("back")}>
            <ArrowLeft size={16} aria-hidden />
            Back
          </button>
          <button className={action} onClick={() => move("advance")}>
            Next
            <ArrowRight size={16} aria-hidden />
          </button>
          <button
            className={action}
            aria-label="Full screen"
            title="Full screen"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void dialog.current?.firstElementChild?.requestFullscreen?.().catch(() => {});
            }}
          >
            <Maximize size={16} aria-hidden />
          </button>
          <button className={action} onClick={onClose}>
            <X size={16} aria-hidden />
            Exit
          </button>
        </div>
      </div>
    </dialog>
  );
}
