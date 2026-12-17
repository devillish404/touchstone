import { z } from "zod";
import { Id, Marks, S3Key, Timestamp } from "./common";

/** What kind of evaluation it is. Only changes labels and defaults on screen. */
export const ExamKind = z.enum(["quiz", "midsem", "endsem", "assignment", "other"]);
export type ExamKind = z.infer<typeof ExamKind>;

/** One paper in a course, e.g. "Mid-semester exam" in "EEE101 Electrical Sciences". */
export const Exam = z.object({
  id: Id,
  courseId: Id, // the course it belongs to; students reach it through the course
  ownerId: Id, // the instructor's Cognito sub: only they can see this exam's copies
  title: z.string().min(1).max(200),
  kind: ExamKind,
  maxMarks: Marks, // the paper's total; the locked rubric must add up to this
  questionPaperKey: S3Key.optional(),
  markingSchemeKey: S3Key.optional(), // only if the instructor has one
  /** Students see their results only after the instructor releases them. */
  resultsReleased: z.boolean(),
  createdAt: Timestamp,
});
export type Exam = z.infer<typeof Exam>;
