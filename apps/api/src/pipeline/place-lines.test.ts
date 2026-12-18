import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createCanvas } from "@napi-rs/canvas";
import { findInk, packInk, unpackInk } from "../pdf/ink";
import { placeLines } from "./place-lines";

const W = 840;
const H = 1188;

/** A page of "writing": every letter is a small block, so the true position of each word is known exactly. */
function page(lines: { text: string; x: number; y: number }[], { tilt = 0, ruling = false } = {}) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f4f1e6";
  ctx.fillRect(0, 0, W, H);
  if (ruling) {
    ctx.fillStyle = "#5570a0";
    for (let y = 60; y < H; y += 36) ctx.fillRect(0, y, W, 1.5);
    ctx.fillRect(50, 0, 2, H);
  }
  ctx.fillStyle = "#222244";
  const words = lines.map(({ text, x, y }) => {
    let at = 0;
    return text.split(" ").map((word) => {
      const from = x + at * 12;
      for (const _ of word) {
        const cx = x + at * 12;
        ctx.fillRect(cx, y - 8 + tilt * (cx - W / 2), 9, 16);
        at++;
      }
      at++;
      return (from + word.length * 6) / W;
    });
  });
  return { ink: findInk(canvas), words };
}

const asRead = (lines: { text: string; y: number }[], off: number[] = [0]) => lines.map((l, i) => ({ middle: l.y / H + off[i % off.length]!, words: l.text.split(" ") }));

function assertPlaced(lines: { text: string; x: number; y: number }[], options: Parameters<typeof page>[1], off?: number[]) {
  const { ink, words } = page(lines, options);
  const placed = placeLines(asRead(lines, off), ink);
  lines.forEach((l, i) => {
    assert.ok(placed[i], `"${l.text}" has no boxes`);
    placed[i]!.forEach((box, n) => {
      assert.ok(Math.abs(box.x + box.w / 2 - words[i]![n]!) < 0.012, `"${l.text}" word ${n}: across`);
      const y = (l.y + (options?.tilt ?? 0) * (words[i]![n]! * W - W / 2)) / H;
      assert.ok(box.y < y && y < box.y + box.h, `"${l.text}" word ${n}: down`);
    });
  });
}

const answer = [
  { text: "Q1. V = IR", x: 90, y: 120 },
  { text: "so R = V/I = 12/3 and that is 4 ohm", x: 130, y: 150 },
  { text: "R = 4", x: 110, y: 180 },
  { text: "Q2. Heat depends on current squared", x: 90, y: 420 },
  { text: "and on time", x: 200, y: 450 },
];

describe("placing lines on the ink", () => {
  test("finds every word, even when the model is a little off", () => assertPlaced(answer, {}, [0.008, -0.008, 0.006]));
  test("printed ruling and a margin line are not writing", () => assertPlaced(answer, { ruling: true }, [0.005, -0.005]));
  test("follows a tilted page", () => assertPlaced(answer, { tilt: 0.03 }, [0.004]));

  test("pieces side by side each get their own part of the row", () =>
    assertPlaced([{ text: "u = 5 m/s", x: 90, y: 200 }, { text: "v = u + at", x: 500, y: 200 }, { text: "a = 2", x: 90, y: 240 }], {}));

  test("a line with no ink near it gets no boxes", () => {
    const { ink } = page(answer);
    const [, , , , , ghost] = placeLines([...asRead(answer), { middle: 0.9, words: ["nothing", "here"] }], ink);
    assert.equal(ghost, undefined);
  });

  test("a blank page and a page with no lines are fine", () => {
    assert.deepEqual(placeLines([{ middle: 0.5, words: ["x"] }], page([]).ink), [undefined]);
    assert.deepEqual(placeLines([], page(answer).ink), []);
  });

  test("the ink map survives being stored", () => {
    const { ink } = page(answer);
    assert.ok(ink.cells.includes(1));
    assert.deepEqual(unpackInk(packInk(ink)), ink);
  });
});
