import { z } from "zod";
import { Id, Timestamp } from "./common";

/**
 * A course is one college course offering, taught by one instructor (the
 * "teacher" role) for one term, e.g. "EEE101 · Electrical Sciences ·
 * Semester 1, 2026-27 · Section 2". It holds the course's exams (quizzes,
 * mid-semester, end-semester).
 *
 * Students join the course once with its join code, and then see every exam
 * in it. Answer sheets are in English.
 */

/** Six characters, no 0/O/1/I so it can be read aloud in class. */
export const JoinCode = z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/, "Join code must be 6 letters or digits");
export type JoinCode = z.infer<typeof JoinCode>;

/** "2026-27": the academic year, July/August to May. */
export const AcademicYear = z.string().regex(/^\d{4}-\d{2}$/, "Academic year looks like 2026-27");
export type AcademicYear = z.infer<typeof AcademicYear>;

/** Which part of the academic year. Most Indian colleges run two semesters plus a summer term. */
export const Term = z.enum(["semester_1", "semester_2", "summer"]);
export type Term = z.infer<typeof Term>;

export const Course = z.object({
  id: Id,
  ownerId: Id, // the instructor's Cognito sub
  code: z.string().min(1).max(20), // "EEE101", as the college writes it
  title: z.string().min(1).max(200), // "Electrical Sciences"
  department: z.string().min(1).max(100).optional(), // "Electrical and Electronics"
  term: Term,
  academicYear: AcademicYear,
  section: z.string().min(1).max(10).optional(), // "2", "L1": when a course has several sections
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
