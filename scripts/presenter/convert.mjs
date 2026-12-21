// Node 24. Keep both the intermediate files and the resulting project outside the repository.
import { createCanvas } from "@napi-rs/canvas";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { VisualDeck, projectZip } from "../../apps/web/src/components/presentations/project.ts";
const [root, title = "Lecture", bottom] = process.argv.slice(2);
const { width, height, pages } = JSON.parse(await readFile(join(root, "layers.json"), "utf8"));
const ctx = createCanvas(1, 1).getContext("2d");
const media = {};
const round = (x) => Math.round(x * 100) / 100;
const scale = 2;

function convert(layer) {
  const { kind, x, y, w, h, color, stroke, weight, file, text, font, size, bold, italic, link } = layer;
  const at = { kind, x: round(x * scale), y: round(y * scale) };
  if (kind === "text") {
    ctx.font = [italic ? "italic" : "normal", bold ? 700 : 400, size * scale + "px", JSON.stringify(font)].join(" ");
    const measured = ctx.measureText(text).width;
    // PowerPoint justifies wrapped text. Match the original run length in the canvas.
    const stretch = w > 0 && text.length > 1 ? (w * scale - measured) / (Array.from(text).length * size * scale) : 0;
    const spacing = Math.round(Math.min(1.06, Math.max(0.86, 1 + stretch)) * 10000) / 10000;
    return { ...at, text, font, size: round(size * scale), bold, italic, color, spacing, link };
  }
  const box = { ...at, w: round(w * scale), h: round(h * scale) };
  if (kind === "image") return { ...box, file };
  return { ...box, color, stroke, weight: weight ? round(weight * scale) : undefined };
}
function prepare({ layout, objects }, index) {
  const title = objects.filter((l) => l.kind === "text").sort((a, b) => a.y - b.y)[0]?.text || "Slide " + (index + 1);
  const footer = Math.min(Number(bottom) || height, ...layout.filter((l) => l.y > height * 0.85).map((l) => l.y));
  // Keep multi-line headings clear of the template's horizontal rule.
  const rule = layout.find((l) => l.y > 0 && l.y < height * 0.25 && l.h < height * 0.02 && l.w > width * 0.5);
  if (rule) {
    const heading = objects.filter((l) => l.kind === "text" && l.y < rule.y);
    const delta = Math.min(0, rule.y - 6 - Math.max(...heading.map((l) => l.y + l.size * 1.15)));
    if (heading.every((l) => l.y + delta >= 0)) for (const l of heading) l.y += delta;
  }
  // Fit overflowing paragraphs above the footer or a diagram directly below them.
  const body = objects.filter((l) => l.kind === "text" && l.y > height * 0.18);
  const top = Math.min(...body.map((l) => l.y));
  const end = Math.max(...body.map((l) => l.y + l.size * 1.15));
  const limit =
    Math.min(
      footer,
      ...objects
        .filter((l) => l.kind === "image" && l.y > top && l.y > end - height * 0.07 && l.w > width * 0.3)
        .map((l) => l.y),
    ) - 5;
  if (end > limit && limit > top) {
    const factor = (limit - top) / (end - top);
    for (const l of body) {
      l.y = top + (l.y - top) * factor;
      l.size *= factor;
      l.w *= factor;
      l.x *= factor;
    }
  }
  const layers = [];
  for (let i = 0; i < objects.length; i++) {
    const l = objects[i];
    if (!l.w) delete l.link;
    if (/^https?$/.test(l.text) && objects[i + 1]?.text === "://" && objects[i + 2]?.kind === "text") {
      const last = objects[i + 2];
      l.link = l.text = l.text + "://" + last.text;
      l.w = last.x + last.w - l.x;
      l.color = "#0000ff";
      i += 2;
    }
    layers.push(convert(l));
    if (l.link && l.w > 0) layers.push(convert({ kind: "rect", color: l.color, x: l.x, y: l.y + l.size, w: l.w, h: 1.2 }));
  }
  return { title, notes: "", layers: [...layout.map((l) => ({ ...convert(l), layout: true })), ...layers] };
}
const results = pages.map(prepare);
for (const { layers } of results)
  for (const l of layers) {
    if (l.kind !== "image" || media[l.file]) continue;
    if (!/^[a-z0-9_-]+\.(png|jpe?g)$/i.test(l.file)) throw Error("Invalid local media filename");
    const bytes = await readFile(join(root, "media", l.file));
    media[l.file] = "data:image/" + (l.file.endsWith(".png") ? "png" : "jpeg") + ";base64," + bytes.toString("base64");
  }
const deck = VisualDeck.parse({
  title,
  width: width * scale,
  height: height * scale,
  background: "#ffffff",
  media,
  pages: results,
});
await writeFile(join(root, "lecture.touchstone.json"), JSON.stringify(deck));
await writeFile(join(root, "presenter.zip"), new Uint8Array(await projectZip(deck).arrayBuffer()));
console.log("Converted", deck.pages.length, "slides and", Object.keys(media).length, "images.");
