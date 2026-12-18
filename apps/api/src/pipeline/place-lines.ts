import type { Box } from "@touchstone/shared";
import type { InkGrid } from "../pdf/ink";

/**
 * Finds where each line the model read really is on the page.
 *
 * The model knows the order of the lines and roughly how far down each one is (it reads that off a
 * printed ruler, within about 1% of the page). It can't say where a line starts or ends. Plain code
 * settles that from the ink: it matches the lines, in order, to rows of ink that are near where the
 * model said and hold about the right amount of writing, then splits each row into words.
 */

export interface ReadLine {
  /** 0 to 1 down the page, from the model. */
  middle: number;
  words: string[];
}

/** How far from the model's position a line may be found (fraction of the page height). */
const REACH = 0.02;
/** Half the height of a line at most, where nothing is written close by. */
const MAX_HALF = 0.016;
/** The model gives side-by-side pieces of writing the same height, to within this. */
const LEVEL = 0.004;

/** One box per word for every line, or undefined for a line whose ink can't be found. */
export function placeLines(lines: readonly ReadLine[], ink: InkGrid): (Box[] | undefined)[] {
  const { cols, rows } = ink;
  const placed: (Box[] | undefined)[] = lines.map(() => undefined);

  // Lines beside each other share one row of ink.
  const groups: number[][] = [];
  const order = lines.map((_, i) => i).sort((a, b) => lines[a]!.middle - lines[b]!.middle || a - b);
  for (const i of order) {
    const last = groups.at(-1);
    if (last && lines[i]!.middle - lines[last[0]!]!.middle <= LEVEL) last.push(i);
    else groups.push([i]);
  }
  if (groups.length === 0) return placed;

  const tilt = findTilt(ink);
  const shift = (c: number) => Math.round(tilt * (c - cols / 2));
  const at = (row: number, c: number) => {
    const r = row + shift(c);
    return r >= 0 && r < rows && ink.cells[r * cols + c] === 1;
  };

  // Ink in each (tilted) row, smoothed over about the height of small letters.
  const perRow = Array.from({ length: rows }, (_, r) => {
    let n = 0;
    for (let c = 0; c < cols; c++) if (at(r, c)) n++;
    return n;
  });
  const around = perRow.map((_, r) => {
    let n = 0;
    for (let k = -3; k <= 3; k++) n += perRow[r + k] ?? 0;
    return n;
  });

  const letters = groups.map((g) => g.reduce((n, i) => n + lines[i]!.words.join("").length, 0));
  const aims = groups.map((g) => lines[g[0]!]!.middle * rows);
  const reach = Math.round(REACH * rows);

  // Ink a letter usually leaves: the middle value over the lines, taking the fullest row near each.
  const samples = aims.map((aim, g) => Math.max(0, ...around.slice(Math.max(0, Math.round(aim) - reach), Math.round(aim) + reach + 1)) / Math.max(1, letters[g]!)).sort((a, b) => a - b);
  const perLetter = samples[Math.floor(samples.length / 2)]!;
  if (perLetter === 0) return placed;

  // Best row for every group, keeping their order (dynamic programming).
  const spread = Array.from({ length: 2 * reach + 1 }, (_, k) => k - reach);
  const rowOf = (g: number, k: number) => Math.round(aims[g]!) + spread[k]!;
  const score = (g: number, k: number) => {
    const r = rowOf(g, k);
    if (r < 0 || r >= rows) return -10;
    const full = around[r]! / (perLetter * Math.max(1, letters[g]!));
    return Math.min(full, 1) - 0.5 * Math.min(Math.max(full - 1.3, 0), 1) - 0.5 * Math.abs(spread[k]! / reach);
  };
  const best: number[][] = [];
  const from: number[][] = [];
  groups.forEach((_, g) => {
    best[g] = [];
    from[g] = [];
    const apart = g === 0 ? 0 : Math.max(2, 0.6 * (aims[g]! - aims[g - 1]!) - 2);
    spread.forEach((_, k) => {
      let top = g === 0 ? 0 : -Infinity;
      let via = -1;
      if (g > 0) {
        for (let p = 0; p < spread.length; p++) {
          if (rowOf(g, k) - rowOf(g - 1, p) < Math.min(apart, 6) ) break;
          // Closer together than the model saw them: possible, but less likely.
          const squeezed = rowOf(g, k) - rowOf(g - 1, p) < apart ? 0.4 : 0;
          if (best[g - 1]![p]! - squeezed > top) [top, via] = [best[g - 1]![p]! - squeezed, p];
        }
      }
      best[g]![k] = top + score(g, k);
      from[g]![k] = via;
    });
  });
  const centre: number[] = [];
  for (let g = groups.length - 1, k = best[g]!.indexOf(Math.max(...best[g]!)); g >= 0; k = from[g]![k]!, g--) {
    if (k < 0) return placed; // no consistent order: show nothing rather than something wrong
    centre[g] = rowOf(g, k);
  }

  // The emptiest row between two neighbours separates them.
  const valley = (a: number, b: number) => {
    let low = a;
    for (let r = a; r <= b; r++) if (perRow[r]! < perRow[low]! || (perRow[r] === perRow[low] && Math.abs(r - (a + b) / 2) < Math.abs(low - (a + b) / 2))) low = r;
    return low;
  };
  const half = Math.round(MAX_HALF * rows);

  groups.forEach((group, g) => {
    const mid = centre[g]!;
    const top = Math.max(0, mid - half, g > 0 ? valley(centre[g - 1]!, mid) : 0);
    const bottom = Math.min(rows - 1, mid + half, g + 1 < groups.length ? valley(mid, centre[g + 1]!) : rows - 1);

    const inked = Array.from({ length: cols }, (_, c) => {
      for (let r = top; r <= bottom; r++) if (at(r, c)) return true;
      return false;
    });
    const runs = runsOf(inked);
    if (runs.length === 0) return;

    for (const [n, piece] of cutAtGaps(runs, group.length).entries()) {
      const { words } = lines[group[n]!]!;
      placed[group[n]!] = wordSpans(words, piece).map(([a, b]) => {
        const drop = shift((a + b) / 2);
        const y = clamp01((top + drop) / rows);
        return { x: a / cols, y, w: (b + 1 - a) / cols, h: clamp01((bottom + 1 + drop) / rows) - y };
      });
    }
  });
  return placed;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

type Run = [from: number, to: number];

/** Stretches of columns with ink. Specks at the ends of a row, away from the writing, are dropped. */
function runsOf(inked: boolean[]): Run[] {
  const runs: Run[] = [];
  inked.forEach((yes, c) => {
    if (!yes) return;
    const last = runs.at(-1);
    if (last && c - last[1] <= 1) last[1] = c;
    else runs.push([c, c]);
  });
  const speck = (r: Run | undefined, next: Run | undefined) => r && next && r[1] - r[0] < 2 && Math.abs(next[0] - r[1]) > 20 && Math.abs(next[1] - r[0]) > 20;
  while (speck(runs[0], runs[1])) runs.shift();
  while (speck(runs.at(-1), runs.at(-2))) runs.pop();
  return runs;
}

/** Splits a row into `n` pieces at its widest gaps. */
function cutAtGaps(runs: Run[], n: number): Run[][] {
  const cuts = runs
    .slice(1)
    .map((r, i) => ({ i: i + 1, gap: r[0] - runs[i]![1] }))
    .sort((a, b) => b.gap - a.gap)
    .slice(0, n - 1)
    .map((x) => x.i)
    .sort((a, b) => a - b);
  return [0, ...cuts].map((start, k) => runs.slice(start, cuts[k] ?? runs.length));
}

/**
 * Where each word starts and ends. Letters have roughly equal widths, so that says about where
 * one word stops and the next begins; the widest gap in the ink near there says exactly.
 */
function wordSpans(words: string[], runs: Run[]): Run[] {
  const [start, end] = [runs[0]![0], runs.at(-1)![1]];
  const letters = words.join(" ").length;
  const width = end - start + 1;
  const gaps = runs.slice(1).map((r, i) => ({ from: runs[i]![1], to: r[0], size: r[0] - runs[i]![1] }));
  const near = Math.max(4, (width / letters) * 2.5);

  const spans: Run[] = [];
  let a = start;
  let done = 0;
  words.forEach((word, i) => {
    if (i === words.length - 1) return void spans.push([a, Math.max(a, end)]);
    done += word.length + 1;
    const guess = start + (width * (done - 0.5)) / letters;
    const gap = gaps
      .filter((x) => x.from >= a && Math.abs((x.from + x.to) / 2 - guess) <= near)
      .sort((x, y) => y.size - Math.abs((y.from + y.to) / 2 - guess) / 2 - (x.size - Math.abs((x.from + x.to) / 2 - guess) / 2))[0];
    const stop = gap ? gap.from : Math.max(a, Math.min(end, Math.round(guess) - 1));
    spans.push([a, stop]);
    a = Math.min(end, gap ? gap.to : stop + 1);
  });
  return spans;
}

/** The slope of the writing: the one that packs the ink into the fewest, fullest rows. At most about 3 degrees. */
function findTilt({ cols, rows, cells }: InkGrid): number {
  const inked: [r: number, c: number][] = [];
  cells.forEach((v, i) => void (v && inked.push([Math.floor(i / cols), (i % cols) - cols / 2])));
  let best = { tilt: 0, sharp: -1 };
  for (let step = 0; step <= 50; step++) {
    const tilt = (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.002; // 0, then outwards, so a tie keeps the page straight
    const perRow = new Float64Array(rows + cols);
    for (const [r, c] of inked) perRow[Math.round(r - tilt * c) + (cols >> 1)]!++;
    const sharp = perRow.reduce((sum, n) => sum + n * n, 0);
    if (sharp > best.sharp * 1.002) best = { tilt, sharp };
  }
  return best.tilt;
}
