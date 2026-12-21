import { z } from "zod";
import { strToU8, zipSync } from "fflate";

const colour = z.string().regex(/^#[0-9a-f]{6}$/i);
const dimension = z.number().positive().max(16000);
const position = z.object({
  layout: z.boolean().optional(),
  x: z.number().min(-16000).max(16000),
  y: z.number().min(-16000).max(16000),
  step: z.int().min(1).max(100).optional(),
});
const filename = z.string().regex(/^[a-zA-Z0-9_-]+\.(png|jpe?g)$/i);
const box = position.extend({ w: dimension, h: dimension });
const layer = z.discriminatedUnion("kind", [
  position.extend({
    kind: z.literal("text"),
    text: z.string().max(5000),
    font: z.string().max(120),
    size: dimension,
    color: colour,
    bold: z.boolean(),
    italic: z.boolean(),
    spacing: z.number().min(0.5).max(2).optional(),
    link: z.url({ protocol: /^https?$/ }).optional(),
  }),
  box.extend({ kind: z.literal("rect"), color: colour, stroke: colour.optional(), weight: dimension.optional() }),
  box.extend({ kind: z.literal("image"), file: filename }),
]);
export type Layer = z.infer<typeof layer>;
export const VisualDeck = z
  .object({
    title: z.string().max(300),
    width: dimension,
    height: dimension,
    background: colour,
    pages: z
      .array(z.object({ title: z.string().max(300), notes: z.string().max(10000), layers: z.array(layer).max(1000) }))
      .min(1)
      .max(200),
    media: z.record(filename, z.string().regex(/^data:image\/(jpeg|png);base64,[a-zA-Z0-9+/]+=*$/)),
  })
  .refine((deck) => deck.pages.every((page) => page.layers.every((l) => l.kind !== "image" || !!deck.media[l.file])));
export type VisualDeck = z.infer<typeof VisualDeck>;

const pkg = {
  name: "lecture",
  private: true,
  type: "module",
  scripts: { editor: "presenter-editor", dev: "vite", build: "vite build" },
  dependencies: { presenter: "0.14.3", "presenter-editor": "0.4.2", vite: "^7.3.1", typescript: "^6.0.2" },
};
const q = (value: unknown) => JSON.stringify(value);

// The upstream editor rewrites literal object declarations. Never interpolate raw model or PDF text.
function declaration(l: Layer) {
  const xy = "x: " + l.x + ", y: " + l.y + (l.step ? ", opacity: 0" : "");
  if (l.kind === "text")
    return (
      "Text(" +
      q(l.text) +
      ", { " +
      xy +
      ", fontSize: " +
      l.size +
      ", fontFamily: " +
      q(l.font) +
      ", fontWeight: " +
      (l.bold ? 700 : 400) +
      ", fontStyle: " +
      q(l.italic ? "italic" : "normal") +
      ", color: Color(" +
      q(l.color) +
      "), letterSpacing: " +
      (l.spacing ?? 1) +
      " })"
    );
  const bounds = xy + ", width: " + l.w + ", height: " + l.h;
  if (l.kind === "image") return "Image({ " + bounds + ", imagePath: " + q("/media/" + l.file) + " })";
  return (
    "Rectangle({ " +
    bounds +
    ", fillColor: Color(" +
    q(l.color) +
    ")" +
    (l.stroke ? ", strokeColor: Color(" + q(l.stroke) + "), strokeWidth: " + (l.weight ?? 1) : "") +
    " })"
  );
}

export function projectFiles(input: VisualDeck) {
  const deck = VisualDeck.parse(input);
  const files: Record<string, Uint8Array> = {};
  const write = (path: string, src: string) => {
    files[path] = strToU8(src + "\n");
  };
  // On Windows TypeScript resolves the editor's virtual file with forward slashes.
  // Supply its base declarations on disk as a fallback for Presenter Editor 0.4.2.
  write(
    "__presenter-editor__.ts",
    'import * as library0 from "presenter";\ndeclare const object: library0.SlideObject;\ndeclare const slide: library0.Slide;\ndeclare const animation: library0.UnitSlideAnimation;',
  );
  write(
    "tsconfig.json",
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "Bundler",
          strict: true,
          skipLibCheck: true,
          noEmit: true,
        },
        include: ["src"],
      },
      null,
      2,
    ),
  );
  write("package.json", JSON.stringify(pkg, null, 2));
  write(
    "README.md",
    `Use Node.js 22.13 or newer. Run npm install and npm run editor in this folder.
Double-click text to edit. Drag objects to move them. Changes are saved in src.
Run npm run dev to play. Press the arrow keys to navigate.
Keep this project on your own computer. It contains your slide content and notes.

This project uses Presenter.js and Presenter Editor by Brian Yu (GPL-3.0-or-later).
https://github.com/brianyu28/presenter`,
  );
  write(
    "index.html",
    '<!doctype html><html><head><meta charset="utf-8"><title>Presentation</title></head><body style="margin:0"><script type="module" src="/src/main.ts"></script></body></html>',
  );
  write(
    "src/main.ts",
    String.raw`import { BrowserCanvasRenderer } from "presenter";
import { presentation } from "./presentation";
document.title = presentation.title ?? "Lecture";
const renderer = new BrowserCanvasRenderer({presentation, cacheDurationMinutes: 0});
renderer.present().then(()=>installLinks(renderer,presentation));
// Expose only explicit web links. Slide content never becomes executable markup.
function installLinks(renderer: BrowserCanvasRenderer, presentation: typeof import("./presentation").presentation) {
  const links = document.createElement("div");
  document.body.append(links);
  const refresh = () => {
    const {slideIndex,canvas} = renderer.state;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const sx = bounds.width/presentation.size.width, sy = bounds.height/presentation.size.height;
    links.replaceChildren();
    for (const obj of presentation.slides[slideIndex].objects) {
      if (!("text" in obj && "x" in obj && "y" in obj && "fontSize" in obj) || typeof obj.text !== "string" || !/^https?:\/\/\S+$/i.test(obj.text)) continue;
      const a = document.createElement("a");
      a.href = obj.text;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.title = obj.text;
      a.setAttribute("aria-label",obj.text);
      Object.assign(a.style,{position:"fixed",zIndex:"5",left:bounds.left+Number(obj.x)*sx+"px",top:bounds.top+Number(obj.y)*sy+"px",height:Number(obj.fontSize)*1.15*sy+"px",width:obj.text.length*Number(obj.fontSize)*0.52*sx+"px"});
      links.append(a);
    }
  };
  let last = -1;
  const check = () => {
    if (last!==renderer.state.slideIndex) {last=renderer.state.slideIndex;refresh();}
    requestAnimationFrame(check);
  };
  window.addEventListener("resize",refresh);
  check();
}
`,
  );
  const ids = deck.pages.map((_, i) => "Slide" + String(i + 1).padStart(2, "0"));
  write(
    "src/presentation.ts",
    `import { Presentation, Size, Color } from "presenter";
${ids.map((id) => "import { " + id + ' } from "./slides/' + id + '";').join("\n")}

export const presentation = Presentation({
  title: ${q(deck.title)},
  size: Size({ width: ${deck.width}, height: ${deck.height} }),
  backgroundColor: Color(${q(deck.background)}),
  slides: [${ids.join(", ")}],
});`,
  );
  deck.pages.forEach(({ title, notes, layers }, i) => {
    const names = layers.map((_, j) => "item" + (j + 1));
    const steps = [...new Set(layers.map((l) => l.step).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
    const animations = steps.map(
      (step) => "[" + layers.flatMap((l, k) => (l.step === step ? ["FadeIn(" + names[k] + ", 300)"] : [])).join(", ") + "]",
    );
    write(
      "src/slides/" + ids[i] + ".ts",
      `import { Slide, Text, Rectangle, Image, Color, FadeIn } from "presenter";

${layers.map((l, k) => "const " + names[k] + " = " + declaration(l) + ";").join("\n")}

export const ${ids[i]} = Slide({
  title: ${q(title)}, notes: ${q(notes)},
  objects: [${names.join(", ")}],
  animations: [${animations.join(", ")}],
});`,
    );
  });
  for (const [name, uri] of Object.entries(deck.media)) {
    files["public/media/" + name] = Uint8Array.from(atob(uri.split(",")[1]!), (c) => c.charCodeAt(0));
  }
  return files;
}

export function projectZip(deck: VisualDeck) {
  return new Blob([new Uint8Array(zipSync(projectFiles(deck), { level: 1 }))], { type: "application/zip" });
}
