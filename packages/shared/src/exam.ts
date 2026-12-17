import { z } from "zod";
import { ClassLevel, Id, Language, Marks, S3Key, Subject, Timestamp } from "./common";

/** Six characters, no 0/O/1/I so it can be read aloud in class. */
export const JoinCode = z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/, "Join code must be 6 letters or digits");
export type JoinCode = z.infer<typeof JoinCode>;

/** One paper set by one teacher, e.g. "Pre-Board 1" in the course "Class 10 B Science". */
export const Exam = z.object({
  id: Id,
  /** The course it belongs to. Optional only so older data stays valid; every new exam has one. */
  courseId: Id.optional(),
  ownerId: Id, // the teacher's Cognito sub: only they can see this exam's copies
  title: z.string().min(1).max(200),
  subject: Subject,
  classLevel: ClassLevel,
  language: Language,
  maxMarks: Marks, // the paper's total; the locked rubric must add up to this
  /** Kept for compatibility. Students now join the course (Course.joinCode), not each exam. */
  joinCode: JoinCode,
  questionPaperKey: S3Key.optional(),
  markingSchemeKey: S3Key.optional(), // only if the school has one
  /** Students see their results only after the teacher releases them. */
  resultsReleased: z.boolean(),
  createdAt: Timestamp,
});
export type Exam = z.infer<typeof Exam>;

/** A student who joined an exam with its join code. Superseded by CourseEnrolment; kept for compatibility. */
export const Enrolment = z.object({
  examId: Id,
  studentId: Id,
  joinedAt: Timestamp,
});
export type Enrolment = z.infer<typeof Enrolment>;
