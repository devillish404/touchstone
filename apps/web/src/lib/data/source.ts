import type { Answer, Copy, CopyDetail, CopySummary, Course, CourseSummary, Exam, Result, Rubric, User } from "@touchstone/shared";

/**
 * Everything the screens can ask for. One function per API endpoint in
 * packages/shared/src/api.ts, returning the contract's types.
 *
 * Two implementations:
 *   fixture: reads fixtures/ (synthetic data, no AWS). Used now and as the demo backup.
 *   live:    calls API Gateway → Lambda (not built yet).
 *
 * Screens only call these functions. They never compute marks or totals:
 * those come from the API (or, in fixture mode, from the recorded results).
 */
export type DataSource = {
  mode: "fixture" | "live";
  me(role: User["role"]): Promise<User>;
  listCourses(user: User): Promise<CourseSummary[]>;
  getCourse(courseId: string): Promise<Course | undefined>;
  listCourseExams(courseId: string): Promise<Exam[]>;
  listExams(user: User): Promise<Exam[]>;
  getExam(examId: string): Promise<Exam | undefined>;
  getRubric(examId: string): Promise<Rubric | undefined>;
  listCopies(examId: string): Promise<CopySummary[]>;
  myCopies(user: User): Promise<CopySummary[]>;
  getCopy(copyId: string): Promise<CopyDetail | undefined>;
};

export type { Answer, Copy, CopyDetail, CopySummary, Course, CourseSummary, Exam, Result, Rubric, User };
