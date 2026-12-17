import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { loadImage, createCanvas } from "@napi-rs/canvas";
import { Page } from "@touchstone/shared";
import { makeTestPdf } from "./make-test-pdf";
import { PDF_DEFAULTS, PdfToPagesError, pdfToPages, type PdfErrorCode, type RenderedPage } from "./pdf-to-pages";

const collect = async (pdf: Uint8Array, options?: Parameters<typeof pdfToPages>[1]) => {
  const pages: RenderedPage[] = [];
  for await (const p of pdfToPages(pdf, options)) pages.push(p);
  return pages;
};

const rejectsWith = (code: PdfErrorCode) => (e: unknown) => {
  assert.ok(e instanceof PdfToPagesError, `expected PdfToPagesError, got ${String(e)}`);
  assert.equal(e.code, code);
  return true;
};

const isWebp = (b: Buffer) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP";

/** Share of pixels that are clearly darker than paper: proves the page isn't blank. */
async function inkShare(webp: Buffer): Promise<number> {
  const img = await loadImage(webp);
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, img.width, img.height);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i]! + data[i + 1]! + data[i + 2]! < 300) dark++;
  return dark / (data.length / 4);
}

/** A typed (not scanned) PDF, like a question paper. Uses a standard font, so it checks pdf.js finds its font files. */
function typedPdf(text: string): Buffer {
  const stream = `BT /F1 24 Tf 72 760 Td (${text}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

describe("pdfToPages", () => {
  test("a 2-page scanned script becomes 2 WebP pages, in order, at the target width", async () => {
    const pdf = await makeTestPdf([{ lines: ["2.  V = IR", "R = V/I = 12/3", "R = 4"] }, { lines: ["3(a) Heat produced depends on current", "H = I²Rt"] }]);
    const pages = await collect(pdf);

    assert.equal(pages.length, 2);
    assert.deepEqual(pages.map((p) => p.index), [0, 1]);
    for (const p of pages) {
      assert.equal(p.width, PDF_DEFAULTS.targetWidth);
      assert.equal(p.height, Math.round((PDF_DEFAULTS.targetWidth * 842) / 595)); // A4 shape kept
      assert.equal(p.contentType, "image/webp");
      assert.ok(isWebp(p.bytes), "bytes are a WebP file");
    }
  });

  test("the handwriting is actually drawn (pages are not blank)", async () => {
    const [page] = await collect(await makeTestPdf([{ lines: ["Ohm's law: V = IR", "R = 4"] }]));
    const ink = await inkShare(page!.bytes);
    assert.ok(ink > 0.001, `expected ink on the page, got ${ink}`);
  });

  test("a typed PDF (question paper) renders with pdf.js's standard fonts", async () => {
    const [page] = await collect(typedPdf("Q1. State Ohm's law."));
    assert.ok((await inkShare(page!.bytes)) > 0.0005);
  });

  test("landscape pages keep their shape", async () => {
    const [page] = await collect(await makeTestPdf([{ lines: ["landscape"], widthPt: 842, heightPt: 595 }]));
    assert.equal(page!.width, PDF_DEFAULTS.targetWidth);
    assert.ok(page!.height < page!.width);
  });

  test("a very tall page is capped so it can't use too much memory", async () => {
    const [page] = await collect(await makeTestPdf([{ lines: ["long strip"], widthPt: 200, heightPt: 3000 }]));
    assert.ok(page!.height <= 4000, `height ${page!.height}`);
    assert.ok(page!.width < PDF_DEFAULTS.targetWidth);
  });

  test("custom width and quality are respected", async () => {
    const pdf = await makeTestPdf([{ lines: ["small"] }]);
    const [small] = await collect(pdf, { targetWidth: 800, quality: 50 });
    const [big] = await collect(pdf, { targetWidth: 800, quality: 95 });
    assert.equal(small!.width, 800);
    assert.ok(small!.bytes.length < big!.bytes.length, "lower quality gives a smaller file");
  });

  test("pages are produced one at a time (stopping early is safe)", async () => {
    const pdf = await makeTestPdf([{ lines: ["1"] }, { lines: ["2"] }, { lines: ["3"] }]);
    let seen = 0;
    for await (const p of pdfToPages(pdf)) {
      seen++;
      assert.equal(p.index, 0);
      break;
    }
    assert.equal(seen, 1);
  });

  test("each page fits the contract's Page schema once it has an S3 key", async () => {
    for await (const p of pdfToPages(await makeTestPdf([{ lines: ["x"] }]))) {
      const record = Page.parse({ index: p.index, imageKey: `exams/e1/copies/c1/page-${p.index}.webp`, width: p.width, height: p.height });
      assert.equal(record.index, 0);
    }
  });

  test("rejects a file that isn't a PDF", async () => {
    await assert.rejects(collect(Buffer.from("this is a JPEG, honest")), rejectsWith("not_a_pdf"));
    await assert.rejects(collect(new Uint8Array()), rejectsWith("not_a_pdf"));
  });

  test("rejects a broken PDF", async () => {
    await assert.rejects(collect(Buffer.from("%PDF-1.4\nnot really a pdf at all\n%%EOF", "latin1")), rejectsWith("not_a_pdf"));
  });

  test("rejects scripts over the page limit", async () => {
    const pdf = await makeTestPdf([{ lines: ["1"] }, { lines: ["2"] }, { lines: ["3"] }]);
    await assert.rejects(collect(pdf, { maxPages: 2 }), rejectsWith("too_many_pages"));
  });
});
