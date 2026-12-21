import { z } from "zod";
import { AddMaterial, CoursePresentation, PresentationInfo } from "@touchstone/shared";
import { Answer, Copy, Course, CourseEnrolment, Exam, Result, Rubric, StepMark, TeacherMarks, User } from "@touchstone/shared";
import type { Item, Table } from "./table";

/**
 * Every read and write of app data. Each item keeps the contract object in
 * `data` and is parsed with its Zod schema when read back, so a bad item
 * fails loudly instead of reaching the web app.
 *
 * Keys (one table, two indexes):
 *   USER#id          PROFILE
 *   COURSE#id        META                gsi1: OWNER#owner      COURSE#createdAt#id
 *   JOIN#code        META                (join code → course id; makes codes unique)
 *   COURSE#id        STUDENT#sid         gsi1: STUDENT#sid      COURSE#joinedAt#courseId
 *   EXAM#id          META                gsi1: COURSE#courseId  EXAM#createdAt#id
 *   EXAM#id          RUBRIC#00001        (one item per version)
 *   COPY#id          META                gsi1: EXAM#examId      COPY#uploadedAt#id
 *                                        gsi2: STUDENT#sid      COPY#uploadedAt#id
 *   COPY#id          ANSWERS | RESULT | TEACHERMARKS | MARKS#questionId
 */

/** One question's checked step marks, written by the pipeline's mark step. */
export const QuestionMarks = z.object({
  questionId: z.string(),
  rubricVersion: z.int().min(1),
  steps: z.array(StepMark),
  feedback: z.string().max(1000).optional(),
});
export type QuestionMarks = z.infer<typeof QuestionMarks>;

const version = (v: number) => `RUBRIC#${String(v).padStart(5, "0")}`;

function read<T extends z.ZodType>(schema: T, item: Item | undefined): z.infer<T> | undefined {
  return item === undefined ? undefined : (schema.parse(item.data) as z.infer<T>);
}

const readAll = <T extends z.ZodType>(schema: T, items: Item[]): z.infer<T>[] => items.map((i) => schema.parse(i.data) as z.infer<T>);

export class Store {
  constructor(private readonly table: Table) {}

  async addMaterial(courseId: string, id: string, data: AddMaterial) {
    await this.table.put({ pk: `COURSE#${courseId}`, sk: `MATERIAL#${id}`, data: AddMaterial.parse(data) }, { onlyIfNew: true });
  }

  async materials(courseId: string) {
    const items = await this.table.query({ pk: `COURSE#${courseId}`, skPrefix: "MATERIAL#" });
    return items.map((item) => ({ ...AddMaterial.parse(item.data), id: item.sk.slice("MATERIAL#".length) }));
  }

  async presentations(courseId: string) {
    return readAll(PresentationInfo, await this.table.query({ pk: `COURSE#${courseId}`, skPrefix: "DECK#" }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async presentation(courseId: string, id: string) {
    return read(CoursePresentation, await this.table.get(`COURSE#${courseId}`, `DECK#${id}`));
  }

  async putPresentation(deck: CoursePresentation) {
    await this.table.put({ pk: `COURSE#${deck.courseId}`, sk: `DECK#${deck.id}`, data: CoursePresentation.parse(deck) },
      deck.revision === 1 ? { onlyIfNew: true } : { revision: deck.revision - 1 });
  }

  // ---------- Users ----------

  async getUser(id: string) {
    return read(User, await this.table.get(`USER#${id}`, "PROFILE"));
  }

  async putUser(user: User) {
    await this.table.put({ pk: `USER#${user.id}`, sk: "PROFILE", data: User.parse(user) });
  }

  // ---------- Courses ----------

  /** Saves a new course and claims its join code. Throws ItemExistsError if the code is taken. */
  async createCourse(course: Course) {
    Course.parse(course);
    await this.table.put({ pk: `JOIN#${course.joinCode}`, sk: "META", courseId: course.id }, { onlyIfNew: true });
    await this.table.put({
      pk: `COURSE#${course.id}`,
      sk: "META",
      gsi1pk: `OWNER#${course.ownerId}`,
      gsi1sk: `COURSE#${course.createdAt}#${course.id}`,
      data: course,
    });
  }

  async getCourse(id: string) {
    return read(Course, await this.table.get(`COURSE#${id}`, "META"));
  }

  async listCoursesByOwner(ownerId: string) {
    return readAll(Course, await this.table.query({ index: "gsi1", pk: `OWNER#${ownerId}`, skPrefix: "COURSE#", newestFirst: true }));
  }

  async findCourseIdByJoinCode(code: string): Promise<string | undefined> {
    const item = await this.table.get(`JOIN#${code}`, "META");
    return typeof item?.courseId === "string" ? item.courseId : undefined;
  }

  async putEnrolment(e: CourseEnrolment) {
    await this.table.put({
      pk: `COURSE#${e.courseId}`,
      sk: `STUDENT#${e.studentId}`,
      gsi1pk: `STUDENT#${e.studentId}`,
      gsi1sk: `COURSE#${e.joinedAt}#${e.courseId}`,
      data: CourseEnrolment.parse(e),
    });
  }

  async getEnrolment(courseId: string, studentId: string) {
    return read(CourseEnrolment, await this.table.get(`COURSE#${courseId}`, `STUDENT#${studentId}`));
  }

  async listEnrolmentsByCourse(courseId: string) {
    return readAll(CourseEnrolment, await this.table.query({ pk: `COURSE#${courseId}`, skPrefix: "STUDENT#" }));
  }

  async listEnrolmentsByStudent(studentId: string) {
    return readAll(
      CourseEnrolment,
      await this.table.query({ index: "gsi1", pk: `STUDENT#${studentId}`, skPrefix: "COURSE#", newestFirst: true }),
    );
  }

  // ---------- Exams ----------

  async putExam(exam: Exam) {
    await this.table.put({
      pk: `EXAM#${exam.id}`,
      sk: "META",
      gsi1pk: `COURSE#${exam.courseId}`,
      gsi1sk: `EXAM#${exam.createdAt}#${exam.id}`,
      data: Exam.parse(exam),
    });
  }

  async getExam(id: string) {
    return read(Exam, await this.table.get(`EXAM#${id}`, "META"));
  }

  async listExamsByCourse(courseId: string) {
    return readAll(Exam, await this.table.query({ index: "gsi1", pk: `COURSE#${courseId}`, skPrefix: "EXAM#", newestFirst: true }));
  }

  // ---------- Rubrics (one item per version; a locked version is never overwritten) ----------

  async putRubric(rubric: Rubric) {
    await this.table.put({ pk: `EXAM#${rubric.examId}`, sk: version(rubric.version), data: Rubric.parse(rubric) }, { unlessLocked: true });
  }

  async getRubric(examId: string, v: number) {
    return read(Rubric, await this.table.get(`EXAM#${examId}`, version(v)));
  }

  async getLatestRubric(examId: string) {
    const [latest] = await this.table.query({ pk: `EXAM#${examId}`, skPrefix: "RUBRIC#", newestFirst: true, limit: 1 });
    return read(Rubric, latest);
  }

  async getLatestLockedRubric(examId: string) {
    const all = readAll(Rubric, await this.table.query({ pk: `EXAM#${examId}`, skPrefix: "RUBRIC#", newestFirst: true }));
    return all.find((r) => r.status === "locked");
  }

  // ---------- Copies ----------

  async nextCopyNumber(examId: string) {
    return this.table.increment("EXAM#" + examId, "SEQUENCE");
  }

  async putCopy(copy: Copy, onlyIfNew = false) {
    await this.table.put(
      {
        pk: `COPY#${copy.id}`,
        sk: "META",
        gsi1pk: `EXAM#${copy.examId}`,
        gsi1sk: `COPY#${copy.uploadedAt}#${copy.id}`,
        gsi2pk: `STUDENT#${copy.studentId}`,
        gsi2sk: `COPY#${copy.uploadedAt}#${copy.id}`,
        data: Copy.parse(copy),
      },
      { onlyIfNew },
    );
  }

  async getCopy(id: string) {
    return read(Copy, await this.table.get(`COPY#${id}`, "META"));
  }

  /** Reads, changes and saves a copy. Throws if it doesn't exist. */
  async updateCopy(id: string, change: (copy: Copy) => Copy) {
    const copy = await this.getCopy(id);
    if (!copy) throw new Error(`Copy ${id} not found`);
    const next = change(copy);
    await this.putCopy(next);
    return next;
  }

  async listCopiesByExam(examId: string) {
    return readAll(Copy, await this.table.query({ index: "gsi1", pk: `EXAM#${examId}`, skPrefix: "COPY#" }));
  }

  async listCopiesByStudent(studentId: string) {
    return readAll(Copy, await this.table.query({ index: "gsi2", pk: `STUDENT#${studentId}`, skPrefix: "COPY#", newestFirst: true }));
  }

  // ---------- What the pipeline produces for a copy ----------

  async putAnswers(copyId: string, answers: Answer[]) {
    await this.table.put({ pk: `COPY#${copyId}`, sk: "ANSWERS", data: z.array(Answer).parse(answers) });
  }

  async getAnswers(copyId: string) {
    return read(z.array(Answer), await this.table.get(`COPY#${copyId}`, "ANSWERS")) ?? [];
  }

  async putQuestionMarks(copyId: string, marks: QuestionMarks) {
    await this.table.put({ pk: `COPY#${copyId}`, sk: `MARKS#${marks.questionId}`, data: QuestionMarks.parse(marks) });
  }

  async getQuestionMarks(copyId: string, questionId: string) {
    return read(QuestionMarks, await this.table.get("COPY#" + copyId, "MARKS#" + questionId));
  }

  async listQuestionMarks(copyId: string) {
    return readAll(QuestionMarks, await this.table.query({ pk: `COPY#${copyId}`, skPrefix: "MARKS#" }));
  }

  async putResult(result: Result) {
    await this.table.put({ pk: `COPY#${result.copyId}`, sk: "RESULT", data: Result.parse(result) });
  }

  async getResult(copyId: string) {
    return read(Result, await this.table.get(`COPY#${copyId}`, "RESULT"));
  }

  async putTeacherMarks(marks: TeacherMarks) {
    await this.table.put({ pk: `COPY#${marks.copyId}`, sk: "TEACHERMARKS", data: TeacherMarks.parse(marks) });
  }

  async getTeacherMarks(copyId: string) {
    return read(TeacherMarks, await this.table.get(`COPY#${copyId}`, "TEACHERMARKS"));
  }
}
