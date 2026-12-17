import { z } from "zod";
import { ClassLevel, Id, Language, Subject, Timestamp } from "./common";
import { JoinCode } from "./exam";

/**
 * A course is one class studying one subject with one teacher for a year,
 * e.g. "Class 10 B · Science · 2026–27". It holds that class's exams
 * (unit tests, half-yearly, pre-boards…).
 *
 * Students join the COURSE once with its join code, and then see every exam
 * in it. (Exam.joinCode is kept for compatibility, but the app uses the
 * course's code.)
 */

/** "2026-27": the Indian school year runs April to March. */
export const AcademicYear = z.string().regex(/^\d{4}-\d{2}$/, "Academic year looks like 2026-27");
export type AcademicYear = z.infer<typeof AcademicYear>;

export const Course = z.object({
  id: Id,
  ownerId: Id, // the teacher's Cognito sub
  title: z.string().min(1).max(200), // "Class 10 B Science"
  subject: Subject,
  classLevel: ClassLevel,
  section: z.string().min(1).max(10).optional(), // "B"
  academicYear: AcademicYear,
  language: Language, // default language of its papers
  joinCode: JoinCode, // students type this once to join the course
  createdAt: Timestamp,
});
export type Course = z.infer<typeof Course>;

/** A student who joined a course with its join code. */
export const CourseEnrolment = z.object({
  courseId: Id,
  studentId: Id,
  joinedAt: Timestamp,
});
export type CourseEnrolment = z.infer<typeof CourseEnrolment>;
