import type { Canvas } from "@napi-rs/canvas";

/**
 * Where the ink is on a page: a coarse black-and-white grid, with the paper's ruled lines removed.
 * Code uses it to find exactly where a line of writing starts, ends and sits (pipeline/place-lines.ts).
 */
export interface InkGrid {
  cols: number;
  rows: number;
  /** One byte per cell, row by row: 1 = ink. */
  cells: Uint8Array;
}

const COLS = 420; // about 4 pixels a cell on our page images
/** Darker than this share of the paper around it counts as ink. Pencil passes; pale printed ruling doesn't. */
const INK_LEVEL = 0.75;
/** A thin unbroken stroke longer than this share of the page is printed ruling or a margin, not writing. */
const RULING = 0.15;

export function findInk(page: Canvas): InkGrid {
  const { width, height } = page;
  const { data } = page.getContext("2d").getImageData(0, 0, width, height);
  const light = new Uint8Array(width * height);
  for (let i = 0; i < light.length; i++) light[i] = (data[i * 4]! * 299 + data[i * 4 + 1]! * 587 + data[i * 4 + 2]! * 114) / 1000;

  // The paper's brightness, block by block, so shadows and yellow paper don't count as ink.
  const block = Math.max(16, Math.round(width / 26));
  const across = Math.ceil(width / block);
  const paper = new Float32Array(across * Math.ceil(height / block));
  for (let b = 0; b < paper.length; b++) {
    const x0 = (b % across) * block;
    const y0 = Math.floor(b / across) * block;
    const seen: number[] = [];
    for (let y = y0; y < Math.min(height, y0 + block); y += 3) for (let x = x0; x < Math.min(width, x0 + block); x += 3) seen.push(light[y * width + x]!);
    seen.sort((p, q) => p - q);
    paper[b] = seen[Math.floor(seen.length * 0.85)]!;
  }

  const cell = width / COLS;
  const rows = Math.ceil(height / cell);
  const dark = new Uint8Array(COLS * rows);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / cell) * COLS;
    const blocks = Math.floor(y / block) * across;
    for (let x = 0; x < width; x++) {
      if (light[y * width + x]! < paper[blocks + Math.floor(x / block)]! * INK_LEVEL) {
        const c = row + Math.min(COLS - 1, Math.floor(x / cell));
        if (dark[c]! < 255) dark[c]!++;
      }
    }
  }
  return removeRuling({ cols: COLS, rows, cells: dark.map((n) => (n >= 2 ? 1 : 0)) });
}

/** Clears long thin strokes, across and down. */
export function removeRuling(grid: InkGrid): InkGrid {
  const { cols, rows } = grid;
  let out = grid.cells;
  const clear = (lines: number, length: number, at: (line: number, i: number) => number) => {
    const cells = out;
    out = Uint8Array.from(cells);
    const least = cols * RULING;
    for (let line = 0; line < lines; line++) {
      let start = 0;
      for (let i = 0; i <= length; i++) {
        if (i < length && cells[at(line, i)]) continue;
        if (i - start >= least) {
          for (let k = start; k < i; k++) {
            // Where writing crosses the ruling there is ink on both sides of it: keep that.
            const crossed = line >= 2 && line < lines - 2 && cells[at(line - 2, k)] && cells[at(line + 2, k)];
            if (!crossed) out[at(line, k)] = 0;
          }
        }
        start = i + 1;
      }
    }
  };
  clear(rows, cols, (r, c) => r * cols + c);
  clear(cols, rows, (c, r) => r * cols + c);
  return { cols, rows, cells: out };
}

/** Eight cells to a byte, for storing. */
export function packInk({ cols, rows, cells }: InkGrid): Uint8Array {
  const out = new Uint8Array(4 + Math.ceil(cells.length / 8));
  new DataView(out.buffer).setUint16(0, cols);
  new DataView(out.buffer).setUint16(2, rows);
  cells.forEach((c, i) => {
    if (c) out[4 + (i >> 3)]! |= 1 << (i & 7);
  });
  return out;
}

export function unpackInk(bytes: Uint8Array): InkGrid {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const cols = view.getUint16(0);
  const rows = view.getUint16(2);
  return { cols, rows, cells: Uint8Array.from({ length: cols * rows }, (_, i) => (bytes[4 + (i >> 3)]! >> (i & 7)) & 1) };
}
