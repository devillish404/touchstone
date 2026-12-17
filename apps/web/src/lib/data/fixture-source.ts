import agreementJson from "@fixtures/demo/agreement.json";
import answersJson from "@fixtures/demo/answers.json";
import copyJson from "@fixtures/demo/copy.json";
import courseJson from "@fixtures/demo/course.json";
import enrolmentsJson from "@fixtures/demo/enrolments.json";
import examJson from "@fixtures/demo/exam.json";
import heatmapJson from "@fixtures/demo/heatmap.json";
import moreCopiesJson from "@fixtures/demo/more-copies.json";
import moreExamsJson from "@fixtures/demo/more-exams.json";
import resultJson from "@fixtures/demo/result.json";
import rubricJson from "@fixtures/demo/rubric.json";
import transcriptJson from "@fixtures/demo/transcript.json";
import usersJson from "@fixtures/demo/users.json";
import { AgreementReport, Answer, Copy, CopySummary as CopySummarySchema, Course, CourseEnrolment, Exam, Heatmap, Result, Rubric, SCHEMA_VERSION, Transcript, User } from "@touchstone/shared";
import { z } from "zod";

import type { CopySummary, CourseSummary, DataSource } from "./source";

/**
 * Fixture mode: the recorded, synthetic demo data in fixtures/demo.
 * Every file is checked against the contract when the app loads it, so a
 * fixture that drifts from the schemas fails loudly instead of rendering wrong.
 */

function parseFixture<T extends z.ZodType>(name: string, schema: T, file: unknown): z.infer<T> {
  const wrapper = z.object({ schemaVersion: z.literal(SCHEMA_VERSION), data: z.unknown() }).parse(file);
  const parsed = schema.safeParse(wrapper.data);
  if (!parsed.success) {
    throw new Error(`fixtures/demo/${name} does not match the contract:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data as z.infer<T>;
}

const users = parseFixture("users.json", z.array(User), usersJson);
const courses = [parseFixture("course.json", Course, courseJson)];
const enrolments = parseFixture("enrolments.json", z.array(CourseEnrolment), enrolmentsJson);
const exams = [parseFixture("exam.json", Exam, examJson), ...parseFixture("more-exams.json", z.array(Exam), moreExamsJson)];
const rubrics = [parseFixture("rubric.json", Rubric, rubricJson)];
const copies = [parseFixture("copy.json", Copy, copyJson)];
const transcripts = [parseFixture("transcript.json", Transcript, transcriptJson)];
const answers = parseFixture("answers.json", z.array(Answer), answersJson);
const results = [parseFixture("result.json", Result, resultJson)];
/** The rest of Quiz 1's class: recorded class-list rows (summaries only, no transcripts or marks behind them). */
const heatmaps = [parseFixture("heatmap.json", Heatmap, heatmapJson)];
const agreements = [parseFixture("agreement.json", AgreementReport, agreementJson)];
const classList = parseFixture("more-copies.json", z.array(CopySummarySchema), moreCopiesJson);

function summarise(copyId: string): CopySummary {
  const copy = copies.find((c) => c.id === copyId)!;
  const result = results.find((r) => r.copyId === copyId);
  return { copy, total: result?.total, maxTotal: result?.maxTotal, flaggedCount: result?.flaggedCount };
}

export const fixtureSource: DataSource = {
  mode: "fixture",

  async me(role) {
    const user = users.find((u) => u.role === role);
    if (!user) throw new Error(`No mock ${role} in fixtures/demo/users.json`);
    return user;
  },

  async listCourses(user) {
    const mine =
      user.role === "teacher"
        ? courses.filter((c) => c.ownerId === user.id)
        : courses.filter((c) => enrolments.some((en) => en.courseId === c.id && en.studentId === user.id));
    return mine.map(
      (course): CourseSummary => ({
        course,
        exams: exams.filter((e) => e.courseId === course.id).length,
        students: enrolments.filter((en) => en.courseId === course.id).length,
      }),
    );
  },

  async getCourse(courseId) {
    return courses.find((c) => c.id === courseId);
  },

  async listCourseExams(courseId) {
    return exams.filter((e) => e.courseId === courseId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async listExams(user) {
    if (user.role === "teacher") return exams.filter((e) => e.ownerId === user.id);
    const joined = new Set(enrolments.filter((en) => en.studentId === user.id).map((en) => en.courseId));
    return exams.filter((e) => e.courseId !== undefined && joined.has(e.courseId));
  },

  async getExam(examId) {
    return exams.find((e) => e.id === examId);
  },

  async getRubric(examId) {
    return rubrics.filter((r) => r.examId === examId).sort((a, b) => b.version - a.version)[0];
  },

  async listCopies(examId) {
    return [...copies.filter((c) => c.examId === examId).map((c) => summarise(c.id)), ...classList.filter((s) => s.copy.examId === examId)].sort(
      (a, b) => a.copy.label.localeCompare(b.copy.label, "en", { numeric: true }),
    );
  },

  async myCopies(user) {
    return copies.filter((c) => c.studentId === user.id).map((c) => summarise(c.id));
  },

  async getCopy(copyId) {
    const copy = copies.find((c) => c.id === copyId);
    if (!copy) return undefined;
    return {
      copy,
      pageUrls: [], // synthetic page images come in a later step
      answers: answers.filter((a) => a.copyId === copyId),
      transcript: transcripts.find((t) => t.copyId === copyId),
      result: results.find((r) => r.copyId === copyId),
    };
  },

  async getHeatmap(examId) {
    return heatmaps.find((h) => h.examId === examId);
  },

  async getAgreement(examId) {
    return agreements.find((a) => a.examId === examId);
  },
};
