import { z } from "zod";
import { Box, Id, PageIndex, S3Key, Timestamp } from "./common";

/**
 * A copy is one student's answer script for one exam.
 *
 * Privacy: scans start AFTER the front page, so no name, roll number or
 * college ID is ever uploaded. The `label` ("Copy 07") is all the AI and the
 * review screen see.
 */

/**
 * uploaded → reading → marking → needs_review → marked
 * Any step can end in failed (see failReason). A copy with no flagged marks goes straight to marked.
 */
export const CopyStatus = z.enum(["uploaded", "reading", "marking", "needs_review", "marked", "failed"]);
export type CopyStatus = z.infer<typeof CopyStatus>;

/** One page image, made from the uploaded PDF. */
export const Page = z.object({
  index: PageIndex,
  imageKey: S3Key,
  width: z.int().positive(), // pixels
  height: z.int().positive(),
});
export type Page = z.infer<typeof Page>;

export const Copy = z.object({
  id: Id,
  examId: Id,
  studentId: Id,
  label: z.string().min(1).max(40), // "Copy 07": never a name, roll number or student ID
  status: CopyStatus,
  pdfKey: S3Key,
  pages: z.array(Page).max(200), // empty until the PDF has been split into pages
  uploadedBy: Id, // the student, or the teacher uploading on their behalf
  uploadedAt: Timestamp,
  updatedAt: Timestamp,
  failReason: z.string().max(500).optional(),
});
export type Copy = z.infer<typeof Copy>;

/** One word read from the handwriting. */
export const Word = z.object({
  id: Id, // unique within the copy, e.g. "p2-w118"
  page: PageIndex,
  line: z.int().min(0), // line number on the page, to rebuild the text in reading order
  text: z.string().min(1).max(200),
  /** Where the word is on the page, to highlight evidence. Missing if the reader gives no positions. */
  box: Box.optional(),
  confidence: z.number().min(0).max(1), // how sure the reader (OCR or model) was
});
export type Word = z.infer<typeof Word>;

export const TranscriptSource = z.enum(["textract", "bedrock", "fixture"]);
export type TranscriptSource = z.infer<typeof TranscriptSource>;

/** Everything read from a copy, in reading order. */
export const Transcript = z.object({
  copyId: Id,
  source: TranscriptSource,
  words: z.array(Word),
  createdAt: Timestamp,
});
export type Transcript = z.infer<typeof Transcript>;

/** The part of the transcript that answers one question. */
export const Answer = z.object({
  copyId: Id,
  questionId: Id,
  attempted: z.boolean(),
  /** Position in the script: 0 = answered first. Decides "first_attempted" for OR choices. */
  order: z.int().min(0).optional(),
  text: z.string().max(20000), // "" when not attempted
  labelled: z.boolean().optional(), // positions from explicit, unambiguous question labels
  wordIds: z.array(Id), // links the text back to positions on the scan
});
export type Answer = z.infer<typeof Answer>;
