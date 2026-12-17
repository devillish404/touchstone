import type { Route } from "next";

import { data, type CopySummary, type Course, type Exam } from "@/lib/data";

export type StudentExam = { exam: Exam; copy: CopySummary | undefined };
export type StudentCourse = { course: Course; exams: StudentExam[] };

/** The student's courses, each with its exams and the student's own copy for each, if any. */
export async function loadStudentDesk(): Promise<{ courses: StudentCourse[] }> {
  const student = await data.me("student");
  const [summaries, copies] = await Promise.all([data.listCourses(student), data.myCopies(student)]);
  const courses = await Promise.all(
    summaries.map(async ({ course }) => ({
      course,
      exams: (await data.listCourseExams(course.id)).map((exam) => ({ exam, copy: copies.find((c) => c.copy.examId === exam.id) })),
    })),
  );
  return { courses };
}

export async function loadStudentCourse(courseId: string) {
  return (await loadStudentDesk()).courses.find((c) => c.course.id === courseId);
}

/** One exam in a course the student joined, with their copy. */
export async function loadStudentExam(examId: string) {
  for (const c of (await loadStudentDesk()).courses) {
    const e = c.exams.find((x) => x.exam.id === examId);
    if (e) return { course: c.course, ...e };
  }
  return undefined;
}

/** Where a student's exam stands, in their words. Display only. */
export function studentStatus(e: StudentExam): { label: string; tone: string } {
  if (!e.copy) return { label: "Not handed in", tone: "text-foreground/60 border-foreground/25" };
  const s = e.copy.copy.status;
  if (s === "failed") return { label: "Upload again", tone: "text-redpen border-redpen/50 border-dashed" };
  if (e.exam.resultsReleased && (s === "marked" || s === "needs_review")) return { label: "Results out", tone: "text-redpen border-redpen/50" };
  if (s === "uploaded" || s === "reading" || s === "marking") return { label: "Being marked", tone: "text-ink border-ink/40" };
  return { label: "Handed in", tone: "text-foreground border-foreground/40" };
}

export const studentCourseHref = (courseId: string) => `/student/courses/${courseId}` as Route;
export const studentUploadHref = (examId: string) => `/student/exams/${examId}/upload` as Route;
export const studentCopyHref = (copyId: string) => `/student/copies/${copyId}` as Route;
