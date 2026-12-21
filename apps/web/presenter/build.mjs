// SPDX-License-Identifier: GPL-3.0-or-later
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const runtime = resolve(dirname(createRequire(import.meta.url).resolve("presenter")), "..");
const read = (path) => readFile(path, "utf8");
const [result, css, license, player, builder, layout, links] = await Promise.all([
  build({ entryPoints: [resolve(dir, "player.js")], bundle: true, format: "iife", minify: true, write: false }),
  read(resolve(dir, "../../../packages/ui/src/styles/globals.css")),
  read(resolve(runtime, "LICENSE")),
  read(resolve(dir, "player.js")),
  read(resolve(dir, "build.mjs")),
  read(resolve(dir,"layout.js")),
  read(resolve(dir,"links.js")),
]);
const tokens = ["paper", "basalt", "ink", "gold"]
  .map((key) => {
    const value = css.match(new RegExp("--" + key + ":\\s*([^;]+);"))?.[1];
    if (!value) throw new Error("Missing theme colour " + key);
    return "--" + key + ":" + value + ";";
  })
  .join("");
const escape = (s) => s.replace(/<\/script/gi, "<\\/script");
const source = JSON.stringify({
  license,
  player,
  layout,
  links,
  builder,
  tokens,
  upstream: "https://github.com/brianyu28/presenter/tree/2f020ec32382ac90d95889a1e7b29bae4b69f531",
  build:
    "Install presenter@0.14.3 and esbuild with npm. Bundle player.js with esbuild --bundle --format=iife and replace the executable script. The original theme tokens are included here.",
});
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Presentation</title>
<style>:root{${tokens}}body{margin:0;overflow:hidden}</style></head><body>
<script id="lecture" type="application/json">__LECTURE_DOCUMENT__</script>
<script id="player-source" type="application/json">${escape(source)}</script>
<script>${escape(result.outputFiles[0].text)}</script></body></html>`;
const out = resolve(dir, "../public/presenter");
await mkdir(out, { recursive: true });
await writeFile(resolve(out, "player.html"), html);
