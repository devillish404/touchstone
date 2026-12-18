import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { GlobalFonts, createCanvas, type Canvas } from "@napi-rs/canvas";

// Lambda has no system fonts, and text in a missing font is drawn as nothing, without an error.
// pdf.js ships Liberation Sans next to the bundle.
const FONT = "TouchstoneRuler";
const fontFile = join(dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "standard_fonts", "LiberationSans-Bold.ttf");
if (!GlobalFonts.registerFromPath(fontFile, FONT)) throw new Error(`The ruler font is missing: ${fontFile}`);

/**
 * Prints a ruler from 0 to 100 down the left side of a page.
 *
 * Asked where a line of handwriting is, the model guesses evenly spaced lines and ends up
 * far off on a real page. Reading the nearest number off a ruler it can see is something it does well.
 * `npm run read:check -w api` measures this.
 */
export function drawRuler(page: Canvas): Canvas {
  const { width, height } = page;
  const unit = width / 1654; // drawn for an A4 page at 200 dpi; other sizes scale with it
  const left = Math.round(110 * unit);
  const canvas = createCanvas(left + width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, left, height);
  ctx.drawImage(page, left, 0);

  const tick = 22 * unit;
  const thick = Math.max(1, 3 * unit);
  ctx.fillStyle = "#cc0000";
  ctx.font = `${Math.round(30 * unit)}px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  for (let n = 2; n < 100; n += 2) {
    const y = (height * n) / 100;
    ctx.globalAlpha = 1;
    ctx.fillText(String(n), left - tick - 8 * unit, y);
    ctx.fillRect(left - tick, y - thick / 2, tick, thick);
    ctx.globalAlpha = 0.25; // a faint line across, so a number can be followed to the far side
    ctx.fillRect(left, y, width, 1);
  }
  return canvas;
}
