import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { findInk, type InkGrid } from "./ink";
import { drawRuler } from "./ruler";
import { getDocument, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

/**
 * Turns an uploaded PDF (one student's answer script) into page images.
 *
 * Pure code: no AWS. The Lambda wraps this, reads the PDF from S3 and writes
 * each page back to S3 as it is rendered. Pages are rendered one at a time so
 * a long script never sits in memory all at once.
 *
 * Libraries: pdf.js (Apache-2.0) renders, @napi-rs/canvas (MIT) draws and
 * encodes WebP. Both have prebuilt binaries for Lambda (Linux x64 / arm64).
 */

export type PdfToPagesOptions = {
  /** Width of every page image in pixels. 1654 px is an A4 page at 200 dpi, enough for handwriting OCR. */
  targetWidth?: number;
  /** WebP quality, 0–100. */
  quality?: number;
  /** Refuse scripts longer than this. */
  maxPages?: number;
  /** Also prepare each page for reading: a copy with a ruler beside it, and a map of the ink. */
  forReading?: boolean;
};

export type ReadablePage = {
  /** The page with a ruler beside it, as WebP. */
  ruled: Uint8Array;
  ink: InkGrid;
};

export type RenderedPage = {
  index: number; // 0-based, like Page.index in the contract
  width: number;
  height: number;
  contentType: "image/webp";
  bytes: Buffer;
  /** When forReading is set. */
  reading?: ReadablePage;
};

export type PdfErrorCode = "not_a_pdf" | "encrypted" | "empty" | "too_many_pages" | "render_failed";

export class PdfToPagesError extends Error {
  constructor(
    readonly code: PdfErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PdfToPagesError";
  }
}

export const PDF_DEFAULTS = { targetWidth: 1654, quality: 80, maxPages: 60 } as const;

/** Longest side allowed for one page image, so an odd page size can't blow up memory. */
const MAX_SIDE = 4000;

// pdf.js needs its font, character-map and decoder files on disk (fonts for typed PDFs,
// wasm decoders for JPEG 2000 / JBIG2 scans).
const pdfjsRoot = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
// The Node binary factory passes this string to fs.readFile. A file: URL
// string breaks bundled fonts on Lambda, where system fonts are absent.
const assetUrl = (folder: string) => join(pdfjsRoot, folder) + "/";

type RenderContext = Parameters<PDFPageProxy["render"]>[0]["canvasContext"];

/** Quick check before handing bytes to pdf.js: every PDF starts with "%PDF-" in its first 1 KB. */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
  return head.includes("%PDF-");
}

/** Renders pages one by one. Throws PdfToPagesError with a code the API can report. */
export async function* pdfToPages(pdf: Uint8Array, options: PdfToPagesOptions = {}): AsyncGenerator<RenderedPage> {
  const { targetWidth, quality, maxPages } = { ...PDF_DEFAULTS, ...options };

  if (!looksLikePdf(pdf)) throw new PdfToPagesError("not_a_pdf", "The file is not a PDF");

  const task = getDocument({
    data: new Uint8Array(pdf), // pdf.js takes ownership of the buffer, so give it a copy
    standardFontDataUrl: assetUrl("standard_fonts"),
    cMapUrl: assetUrl("cmaps"),
    wasmUrl: assetUrl("wasm"),
    iccUrl: assetUrl("iccs"),
    verbosity: 0,
  });

  let doc;
  try {
    doc = await task.promise;
  } catch (e) {
    const name = (e as Error).name;
    if (name === "PasswordException") throw new PdfToPagesError("encrypted", "The PDF is password-protected");
    throw new PdfToPagesError("not_a_pdf", `The PDF could not be opened: ${(e as Error).message}`);
  }

  try {
    if (doc.numPages === 0) throw new PdfToPagesError("empty", "The PDF has no pages");
    if (doc.numPages > maxPages) {
      throw new PdfToPagesError("too_many_pages", `The PDF has ${doc.numPages} pages; the limit is ${maxPages}`);
    }

    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      try {
        const base = page.getViewport({ scale: 1 });
        let scale = targetWidth / base.width;
        if (base.height * scale > MAX_SIDE) scale = MAX_SIDE / base.height;
        const viewport = page.getViewport({ scale });
        const width = Math.round(viewport.width);
        const height = Math.round(viewport.height);

        const canvas = createCanvas(width, height);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff"; // scans with transparency would otherwise turn black in WebP
        ctx.fillRect(0, 0, width, height);
        await page.render({ canvas: null, canvasContext: ctx as unknown as RenderContext, viewport }).promise;

        yield {
          index: n - 1,
          width,
          height,
          contentType: "image/webp",
          bytes: await canvas.encode("webp", quality),
          ...(options.forReading ? { reading: { ruled: await drawRuler(canvas).encode("webp", 85), ink: findInk(canvas) } } : {}),
        };
      } catch (e) {
        if (e instanceof PdfToPagesError) throw e;
        throw new PdfToPagesError("render_failed", `Page ${n} could not be rendered: ${(e as Error).message}`);
      } finally {
        page.cleanup();
      }
    }
  } finally {
    await task.destroy();
  }
}
