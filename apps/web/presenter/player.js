// SPDX-License-Identifier: GPL-3.0-or-later
import { Presentation, Slide, Text, Image, Rectangle, BrowserCanvasRenderer, Color, FadeIn, Size } from "presenter";
import { installLinks } from "./links.js";
import { layoutLecture } from "./layout.js";

const { lecture, theme, preview, position, visual } = JSON.parse(document.getElementById("lecture").textContent);
const deck = visual ?? layoutLecture(lecture, theme, position);
document.title = deck.title;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const slides = deck.pages.map((page) => {
  const steps = new Map();
  const objects = page.layers.map((l) => {
    const common = { x: l.x, y: l.y, opacity: !preview && l.step ? 0 : 1 };
    const obj =
      l.kind === "text"
        ? Text(l.text, {
            ...common,
            fontFamily: l.font,
            fontSize: l.size,
            fontStyle: l.italic ? "italic" : "normal",
            fontWeight: l.bold ? 700 : 400,
            color: Color(l.color),
            letterSpacing: l.spacing ?? 1,
          })
        : l.kind === "rect"
          ? Rectangle({
              ...common,
              width: l.w,
              height: l.h,
              fillColor: Color(l.color),
              strokeColor: Color(l.stroke ?? l.color),
              strokeWidth: l.weight ?? 0,
            })
          : Image({ ...common, width: l.w, height: l.h, imagePath: deck.media[l.file] });
    if (!preview && l.step) {
      if (!steps.has(l.step)) steps.set(l.step, []);
      steps.get(l.step).push(FadeIn(obj, reduce ? 0 : 300));
    }
    return obj;
  });
  return Slide({
    title: page.title,
    notes: page.notes,
    description: page.title,
    objects,
    animations: [...steps.keys()].sort((a, b) => a - b).map((k) => steps.get(k)),
  });
});
const presentation = Presentation({
  title: deck.title,
  slides,
  size: Size({ width: deck.width, height: deck.height }),
  backgroundColor: Color(deck.background),
});
const renderer = new BrowserCanvasRenderer({ presentation, cacheDurationMinutes: 0 });
renderer
  .present()
  .then(() => {
    if (!preview && deck.pages.some((p) => p.layers.some((l) => l.link))) installLinks(renderer, presentation);
    if (!preview && window.parent !== window) {
      window.addEventListener("message", (e) => {
        if (e.source !== parent) return;
        if (e.data === "advance") renderer.next();
        if (e.data === "back") renderer.previous();
      });
      window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") parent.postMessage("exit", "*");
      });
    }
  })
  .catch(() => {
    document.body.textContent = "This slide could not be displayed.";
  });
