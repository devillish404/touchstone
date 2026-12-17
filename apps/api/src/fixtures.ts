import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { SCHEMA_VERSION } from "@touchstone/shared";

/**
 * Reads the synthetic fixtures in /fixtures (fixture mode and tests).
 * Every file is { schemaVersion, data } and is checked against the contract on load.
 */
export const FIXTURES_ROOT = resolve(import.meta.dirname, "../../../fixtures");

export function loadFixture<T extends z.ZodType>(set: string, file: string, schema: T, root = FIXTURES_ROOT): z.infer<T> {
  const raw: unknown = JSON.parse(readFileSync(join(root, set, file), "utf8"));
  const wrapped = z.object({ schemaVersion: z.literal(SCHEMA_VERSION), data: z.unknown() }).parse(raw);
  return schema.parse(wrapped.data) as z.infer<T>;
}
