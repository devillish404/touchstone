import { z } from "zod";

/**
 * Building blocks used by every other schema.
 *
 * Contract rule: changes here only ADD. New fields are optional, nothing is
 * renamed or removed, so stored data and fixtures stay valid.
 */

/** Bumped only if a breaking change is ever unavoidable. Fixture files carry it. */
export const SCHEMA_VERSION = 1;

/** Opaque id (DynamoDB key, Cognito sub, etc.). Never contains personal data. */
export const Id = z.string().min(1).max(128);
export type Id = z.infer<typeof Id>;

/** ISO 8601 date-time with offset, e.g. "2026-12-18T10:30:00Z". */
export const Timestamp = z.iso.datetime({ offset: true });
export type Timestamp = z.infer<typeof Timestamp>;

/** S3 object key. The bucket is private; the web app only ever gets short-lived links. */
export const S3Key = z.string().min(1).max(1024);
export type S3Key = z.infer<typeof S3Key>;

/** Marks are never negative and move in half-mark steps, as in CBSE marking schemes. */
export const Marks = z.number().min(0).max(1000).multipleOf(0.5);
export type Marks = z.infer<typeof Marks>;

/** A rectangle on a page. Every value is a fraction of the page size (0 to 1), so it survives resizing. */
export const Box = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0).max(1),
  h: z.number().min(0).max(1),
});
export type Box = z.infer<typeof Box>;

/** Page numbers start at 0. */
export const PageIndex = z.int().min(0).max(500);

export const Subject = z.enum(["science", "maths", "hindi"]);
export type Subject = z.infer<typeof Subject>;

export const Language = z.enum(["en", "hi"]);
export type Language = z.infer<typeof Language>;

export const ClassLevel = z.union([z.literal(10), z.literal(12)]);
export type ClassLevel = z.infer<typeof ClassLevel>;

/** How sure the model says it is. Code also lowers trust when the handwriting was hard to read. */
export const Confidence = z.enum(["high", "medium", "low"]);
export type Confidence = z.infer<typeof Confidence>;

/** Marks with these confidence levels always go to the teacher for review. */
export const REVIEW_CONFIDENCE: readonly Confidence[] = ["medium", "low"];

/** If any word in the evidence was read with less than this OCR confidence, the mark is flagged. */
export const MIN_OCR_CONFIDENCE = 0.8;

/** A quote counts as found if it matches part of the answer this closely after normalising (1 = exact). */
export const QUOTE_MATCH_THRESHOLD = 0.85;
