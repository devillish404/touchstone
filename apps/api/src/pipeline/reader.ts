import { reserve } from "../model/allowance";
import { DetectDocumentTextCommand, TextractClient, type Block } from "@aws-sdk/client-textract";
import type { Word } from "@touchstone/shared";

/**
 * Reads the words on one page image, in reading order, with positions and confidence.
 * Textract gives positions, which is what lets the review screen highlight evidence on the scan.
 */
export interface Reader {
  readonly source: "textract" | "fixture";
  readPage(page: { index: number; jpeg: Uint8Array }): Promise<Word[]>;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Textract blocks → contract words. Lines come in reading order; each line's words in order. */
export function wordsFromBlocks(pageIndex: number, blocks: readonly Block[]): Word[] {
  const byId = new Map(blocks.filter((b) => b.Id).map((b) => [b.Id!, b]));
  const words: Word[] = [];
  let line = 0;
  for (const block of blocks) {
    if (block.BlockType !== "LINE") continue;
    const childIds = block.Relationships?.filter((r) => r.Type === "CHILD").flatMap((r) => r.Ids ?? []) ?? [];
    let any = false;
    for (const id of childIds) {
      const w = byId.get(id);
      const text = w?.Text?.trim();
      if (!w || w.BlockType !== "WORD" || !text) continue;
      const box = w.Geometry?.BoundingBox;
      words.push({
        id: `p${pageIndex}-w${words.length}`,
        page: pageIndex,
        line,
        text: text.slice(0, 200),
        ...(box
          ? { box: { x: clamp01(box.Left ?? 0), y: clamp01(box.Top ?? 0), w: clamp01(box.Width ?? 0), h: clamp01(box.Height ?? 0) } }
          : {}),
        confidence: clamp01((w.Confidence ?? 0) / 100),
      });
      any = true;
    }
    if (any) line++;
  }
  return words;
}

export class TextractReader implements Reader {
  readonly source = "textract" as const;
  constructor(private readonly client = new TextractClient({ maxAttempts: 1 })) {}

  async readPage(page: { index: number; jpeg: Uint8Array }) {
    for (let retry = 0; ; retry++) {
      await reserve("ocr");
      try {
        const out = await this.client.send(new DetectDocumentTextCommand({ Document: { Bytes: page.jpeg } }));
        return wordsFromBlocks(page.index, out.Blocks ?? []);
      } catch (error) {
        if (!(error instanceof Error) || !["ProvisionedThroughputExceededException", "ThrottlingException"].includes(error.name) || retry >= 5)
          throw error;
        await new Promise((resolve) => setTimeout(resolve, 1100 * 2 ** retry + Math.random() * 800));
      }
    }
  }
}

/** Replays a recorded transcript, page by page. */
export class FixtureReader implements Reader {
  readonly source = "fixture" as const;
  constructor(private readonly words: readonly Word[]) {}

  async readPage(page: { index: number }) {
    return this.words.filter((w) => w.page === page.index);
  }
}

/** Word ids are unique per copy: renumber after joining pages. */
export function joinPages(pages: readonly Word[][]): Word[] {
  return pages.flat().map((w, i) => ({ ...w, id: `p${w.page}-w${i}` }));
}
