import type { Route } from "next";

/** Links between instructor screens. No data imports, so client components can use them. */
export const courseHref = (courseId: string) => `/instructor/courses/${courseId}` as Route;
export const examHref = (courseId: string, examId: string) => `/instructor/courses/${courseId}/exams/${examId}` as Route;
export const examPageHref = (courseId: string, examId: string, page: "rubric" | "heatmap" | "agreement") => `${examHref(courseId, examId)}/${page}` as Route;
export const copyHref = (courseId: string, examId: string, copyId: string) => `${examHref(courseId, examId)}/copies/${copyId}` as Route;
export const newExamHref = (courseId: string) => `/instructor/courses/${courseId}/exams/new` as Route;

export const presentationsHref = (courseId: string) => `/instructor/courses/${courseId}/presentations` as Route;
