/**
 * Try the PDF → page images step on your own machine (no AWS).
 *
 *   npm run pdf:pages -w api -- path/to/script.pdf      # a PDF you have
 *   npm run pdf:pages -w api -- --demo                  # a synthetic 3-page script
 *
 * Images go to apps/api/.out/<name>/ (gitignored: real scans must never be committed).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { makeTestPdf } from "../src/pdf/make-test-pdf";
import { PdfToPagesError, pdfToPages } from "../src/pdf/pdf-to-pages";

const arg = process.argv[2];
if (!arg) {
  console.error("Usage: npm run pdf:pages -w api -- <file.pdf> | --demo");
  process.exit(1);
}

const pdf =
  arg === "--demo"
    ? await makeTestPdf([
        { lines: ["1.  (c) ohm"] },
        { lines: ["2.  V = IR", "R = V/I = 12/3", "R = 4"] },
        { lines: ["3(a) Heat produced depends on current", "H = I²Rt"] },
      ])
    : readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), arg));

const name = arg === "--demo" ? "demo" : basename(arg, ".pdf");
const outDir = resolve(import.meta.dirname, "../.out", name);
mkdirSync(outDir, { recursive: true });

console.log(`${name}: ${(pdf.length / 1024).toFixed(0)} KB PDF`);
const started = performance.now();
let total = 0;
try {
  for await (const page of pdfToPages(pdf)) {
    const file = join(outDir, `page-${page.index}.webp`);
    writeFileSync(file, page.bytes);
    total += page.bytes.length;
    console.log(`  page ${page.index}: ${page.width}×${page.height}, ${(page.bytes.length / 1024).toFixed(0)} KB`);
  }
} catch (e) {
  if (e instanceof PdfToPagesError) {
    console.error(`✗ ${e.code}: ${e.message}`);
    process.exit(1);
  }
  throw e;
}
const seconds = ((performance.now() - started) / 1000).toFixed(1);
const peakMb = (process.resourceUsage().maxRSS / 1024).toFixed(0);
console.log(`✓ ${(total / 1024).toFixed(0)} KB of images in ${seconds}s, peak memory ${peakMb} MB → ${outDir}`);
