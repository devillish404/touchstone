import type { Route } from "next";

import { data, type Course, type CopySummary, type Exam, type Rubric } from "@/lib/data";

export type ExamRow = { exam: Exam; rubric: Rubric | undefined; copies: CopySummary[] };
export type CourseRow = { course: Course; students: number; exams: ExamRow[] };

async function examRow(exam: Exam): Promise<ExamRow> {
  const [rubric, copies] = await Promise.all([data.getRubric(exam.id), data.listCopies(exam.id)]);
  return { exam, rubric, copies };
}

/** Everything on the instructor's desk: their courses, each with its exams, rubrics and copies. */
export async function loadTeacherDesk(): Promise<CourseRow[]> {
  const teacher = await data.me("teacher");
  const summaries = await data.listCourses(teacher);
  return Promise.all(
    summaries.map(async ({ course, students }) => ({
      course,
      students,
      exams: await Promise.all((await data.listCourseExams(course.id)).map(examRow)),
    })),
  );
}

export async function loadCourse(courseId: string): Promise<CourseRow | undefined> {
  const course = await data.getCourse(courseId);
  if (!course) return undefined;
  const teacher = await data.me("teacher");
  const summary = (await data.listCourses(teacher)).find((s) => s.course.id === courseId);
  if (!summary) return undefined; // not this instructor's course
  return {
    course,
    students: summary.students,
    exams: await Promise.all((await data.listCourseExams(courseId)).map(examRow)),
  };
}

/** Counts of records the API returned, for the strips at the top. Nothing is added up from marks. */
export function deskCounts(exams: ExamRow[]) {
  const copies = exams.flatMap((r) => r.copies);
  return {
    flagged: copies.reduce((n, c) => n + (c.flaggedCount ?? 0), 0),
    read: copies.filter((c) => c.copy.status === "marked" || c.copy.status === "needs_review").length,
    copies: copies.length,
    released: exams.filter((r) => r.exam.resultsReleased).length,
    exams: exams.length,
    firstFlagged: exams.find((r) => r.copies.some((c) => (c.flaggedCount ?? 0) > 0)),
  };
}

/** "Quiz 1 (demo, synthetic)" → { name: "Quiz 1", note: "demo, synthetic" } */
export function splitTitle(title: string) {
  const note = title.match(/\((.*)\)$/)?.[1];
  return { name: title.replace(/\s*\((.*)\)$/, ""), note };
}

/** One of the instructor's exams, with its course, rubric and class list. Undefined if it isn't theirs. */
export async function loadExam(courseId: string, examId: string) {
  const row = await loadCourse(courseId);
  const exam = row?.exams.find((e) => e.exam.id === examId);
  return row && exam ? { course: row.course, ...exam } : undefined;
}

export const courseHref = (courseId: string) => `/instructor/courses/${courseId}` as Route;
export const examHref = (courseId: string, examId: string) => `/instructor/courses/${courseId}/exams/${examId}` as Route;
export const examPageHref = (courseId: string, examId: string, page: "rubric" | "heatmap" | "agreement") => `${examHref(courseId, examId)}/${page}` as Route;
export const copyHref = (courseId: string, examId: string, copyId: string) => `${examHref(courseId, examId)}/copies/${copyId}` as Route;
export const newExamHref = (courseId: string) => `/instructor/courses/${courseId}/exams/new` as Route;
