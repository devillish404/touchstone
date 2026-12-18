import { drawScanJpeg, jpegsToPdf } from "../pdf/make-test-pdf";
import { pdfToPages } from "../pdf/pdf-to-pages";

/**
 * Not deployed. Bundled exactly like the PDF Lambdas and run on Linux by
 * scripts/lambda-selftest.ts, to prove pdf.js and canvas load from the bundle.
 */
export async function handler() {
  // A scanned page (JPEG inside a PDF) and a typed one (needs pdf.js's standard fonts).
  const scan = await drawScanJpeg(["1. V = IR", "R = 12/3 = 4 ohm"]);
  const scanned = jpegsToPdf([{ jpeg: scan, widthPx: 1240, heightPx: 1754 }]);
  const stream = "BT /F1 24 Tf 72 760 Td (Question 1: state Ohm's law) Tj ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.7\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const out: Array<{ name: string; width: number; height: number; webp: number; ruled: number }> = [];
  for (const [name, bytes] of [["scanned", scanned], ["typed", Buffer.from(pdf, "latin1")]] as const) {
    for await (const p of pdfToPages(bytes, { forReading: true })) {
      out.push({ name, width: p.width, height: p.height, webp: p.bytes.length, ruled: p.reading?.ruled.length ?? 0 });
    }
  }
  return out;
}
