import { createCanvas } from "@napi-rs/canvas";

/**
 * Builds small synthetic "scanned" PDFs for tests and demos: each page is a
 * JPEG photo of made-up handwriting-style text, the way a phone or scanner
 * PDF stores pages. No real student data is ever used.
 */

export type TestPage = {
  lines: string[];
  /** Page size in PDF points (1/72 inch). Default A4 portrait. */
  widthPt?: number;
  heightPt?: number;
};

const A4 = { widthPt: 595, heightPt: 842 };

/** Draws a page of fake answer text and returns it as a JPEG. */
export async function drawScanJpeg(lines: string[], widthPx = 1240, heightPx = 1754): Promise<Buffer> {
  const canvas = createCanvas(widthPx, heightPx);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fbfaf4"; // off-white paper
  ctx.fillRect(0, 0, widthPx, heightPx);
  ctx.strokeStyle = "#c9d6ea"; // ruled lines
  for (let y = 120; y < heightPx; y += 60) {
    ctx.beginPath();
    ctx.moveTo(60, y);
    ctx.lineTo(widthPx - 60, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#1f2a6b"; // blue ink
  ctx.font = "38px sans-serif";
  lines.forEach((line, i) => ctx.fillText(line, 90, 110 + i * 60));
  return canvas.encode("jpeg", 85);
}

/** Wraps JPEG pages into a minimal, valid PDF (one full-page image per page). */
export function jpegsToPdf(pages: { jpeg: Buffer; widthPx: number; heightPx: number; widthPt?: number; heightPt?: number }[]): Buffer {
  const objects: Buffer[] = [];
  const add = (body: Buffer | string) => {
    objects.push(typeof body === "string" ? Buffer.from(body, "latin1") : body);
    return objects.length; // object number
  };

  // Reserve 1 = catalog, 2 = page tree; fill them in at the end.
  add("");
  add("");
  const pageRefs: number[] = [];
  for (const p of pages) {
    const w = p.widthPt ?? A4.widthPt;
    const h = p.heightPt ?? A4.heightPt;
    const image = add(
      Buffer.concat([
        Buffer.from(
          `<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
          "latin1",
        ),
        p.jpeg,
        Buffer.from("\nendstream", "latin1"),
      ]),
    );
    const draw = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
    const content = add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    pageRefs.push(
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`),
    );
  }
  objects[0] = Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1");
  objects[1] = Buffer.from(`<< /Type /Pages /Kids [${pageRefs.map((r) => `${r} 0 R`).join(" ")}] /Count ${pageRefs.length} >>`, "latin1");

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1")];
  let offset = chunks[0]!.length;
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(offset);
    const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), body, Buffer.from("\nendobj\n", "latin1")]);
    chunks.push(chunk);
    offset += chunk.length;
  });
  const xref =
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(chunks);
}

/** A synthetic answer script: one scanned page per entry. */
export async function makeTestPdf(pages: TestPage[]): Promise<Buffer> {
  const rendered = await Promise.all(
    pages.map(async (p) => {
      const widthPt = p.widthPt ?? A4.widthPt;
      const heightPt = p.heightPt ?? A4.heightPt;
      const widthPx = Math.round((widthPt / 72) * 150); // a 150 dpi scan
      const heightPx = Math.round((heightPt / 72) * 150);
      return { jpeg: await drawScanJpeg(p.lines, widthPx, heightPx), widthPx, heightPx, widthPt, heightPt };
    }),
  );
  return jpegsToPdf(rendered);
}
