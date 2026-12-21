import { presentationHandlers } from "./presentations";
import type { PresentationJob } from "@touchstone/shared";
import { createHash, randomInt, randomUUID } from "node:crypto";
import {
  MAX_UPLOAD_BYTES,
  Rubric,
  rubricMaxMarks,
  type Copy,
  type CopySummary,
  type Course,
  type Exam,
  type Result,
  type Role,
  type User,
} from "@touchstone/shared";
import { keys, getTranscript, type Files } from "../data/files";
import type { Store } from "../data/store";
import { ItemExistsError } from "../data/table";
import { computeAgreement, computeHeatmap } from "../marking/analytics";
import { computeResult } from "../marking/compute-result";
import { HttpError, forbidden, notFound, type Caller, type Handlers } from "./router";

/**
 * The API's handlers: access rules, then the store. No marking logic lives here;
 * marks come from the pipeline and totals from computeResult.
 */
export interface ApiDeps {
  store: Store;
  files: Files;
  now: () => Date;
  /** Starts the marking pipeline for a copy. */
  startPipeline: (input: { copyId: string; rubricVersion: number }) => Promise<void>;
  /** Starts drafting a rubric from the question paper (asynchronous). */
  startPresentation: (input: PresentationJob) => Promise<void>;
  startDraft: (input: { examId: string; version: number }) => Promise<void>;
  /** A person's Cognito groups: the source of truth for their role (the token can be out of date). */
  roles: RoleGroups;
}

export interface RoleGroups {
  get(userId: string): Promise<Role[]>;
  add(userId: string, role: Role): Promise<void>;
  remove(userId: string, role: Role): Promise<void>;
}

const ROLE_NAME: Record<Role, string> = { teacher: "an instructor", student: "a student" };

const JOIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
const joinCode = () => Array.from({ length: 6 }, () => JOIN_ALPHABET[randomInt(JOIN_ALPHABET.length)]).join("");

export function makeHandlers(deps: ApiDeps): Handlers {
  const { store, files } = deps;
  const now = () => deps.now().toISOString();

  // ---------- Access ----------

  async function courseFor(caller: Caller, courseId: string): Promise<Course> {
    const course = await store.getCourse(courseId);
    if (!course) throw notFound("Course");
    if (caller.role === "teacher" ? course.ownerId !== caller.id : !(await store.getEnrolment(courseId, caller.id))) throw forbidden();
    return course;
  }

  async function examFor(caller: Caller, examId: string): Promise<Exam> {
    const exam = await store.getExam(examId);
    if (!exam) throw notFound("Exam");
    if (caller.role === "teacher") {
      if (exam.ownerId !== caller.id) throw forbidden();
    } else if (!(await store.getEnrolment(exam.courseId, caller.id))) {
      throw forbidden("Join this exam's course first");
    } else if (!(await isOpen(exam))) {
      throw notFound("Exam"); // say nothing about an exam that's still being set up
    }
    return exam;
  }

  /** The instructor has finished setting the exam up: its rubric has been locked. It stays open while a later version is edited. */
  const isOpen = async (exam: Exam) => exam.resultsReleased || (await store.getLatestLockedRubric(exam.id)) !== undefined;

  /** A course's exams as this person may see them: students only get the ones that are open. */
  async function examsIn(caller: Caller, courseId: string): Promise<Exam[]> {
    const exams = await store.listExamsByCourse(courseId);
    if (caller.role === "teacher") return exams;
    const open = await Promise.all(exams.map(isOpen));
    return exams.filter((_, i) => open[i]);
  }

  const ownExam = async (caller: Caller, examId: string) => examFor(caller, examId);
  const editableExam = async (caller: Caller, examId: string) => {
    const exam = await ownExam(caller, examId);
    if (exam.resultsReleased) throw new HttpError("validation_failed", "Results have been released.");
    return exam;
  }; // teacher-only routes: who already checked

  async function copyFor(caller: Caller, copyId: string): Promise<{ copy: Copy; exam: Exam }> {
    const copy = await store.getCopy(copyId);
    if (!copy) throw notFound("Copy");
    const exam = await store.getExam(copy.examId);
    if (!exam) throw notFound("Exam");
    if (caller.role === "teacher" ? exam.ownerId !== caller.id : copy.studentId !== caller.id) throw forbidden();
    return { copy, exam };
  }

  function visibleExam(caller: Caller, exam: Exam) {
    if (caller.role === "teacher") return exam;
    const { markingSchemeKey: _scheme, questionPaperKey: _paper, ...visible } = exam;
    return visible;
  }

  async function courseSummary(caller: Caller, course: Course) {
    const [exams, students] = await Promise.all([examsIn(caller, course.id), store.listEnrolmentsByCourse(course.id)]);
    return { course, exams: exams.length, students: students.length };
  }

  async function summary(copy: Copy, exam: Exam, forStudent: boolean): Promise<CopySummary> {
    const result = forStudent && (!exam.resultsReleased || copy.status !== "marked") ? undefined : await store.getResult(copy.id);
    return result && (!forStudent || !result.flaggedCount)
      ? { copy, rubricVersion: result.rubricVersion, total: result.total, maxTotal: result.maxTotal, flaggedCount: result.flaggedCount }
      : { copy };
  }

  async function resultsOf(examId: string, selected?: Copy[]): Promise<Result[]> {
    const copies = selected ?? (await store.listCopiesByExam(examId));
    return (await Promise.all(copies.map((c) => store.getResult(c.id)))).filter((r): r is Result => r !== undefined);
  }

  /** Starts the pipeline; if that fails, the copy says so instead of waiting forever. */
  async function startOrFail(copy: Copy, rubricVersion: number) {
    try {
      await deps.startPipeline({ copyId: copy.id, rubricVersion });
    } catch (e) {
      await store.putCopy({ ...copy, status: "failed", failReason: "Marking couldn't start. Use re-mark to try again.", updatedAt: now() });
      throw new HttpError("pipeline_failed", "Marking couldn't start; the copy is saved and can be re-marked", undefined, e);
    }
  }

  async function latestRubric(examId: string): Promise<Rubric> {
    const r = await store.getLatestRubric(examId);
    if (!r) throw notFound("Rubric");
    return r;
  }

  return {
    // ---------- Me ----------

    async me({ caller }) {
      const saved = await store.getUser(caller.id);
      const user: User = {
        id: caller.id,
        role: caller.role,
        email: caller.email,
        displayName: caller.name ?? saved?.displayName ?? caller.email.split("@")[0]!,
      };
      if (!saved || saved.role !== user.role || saved.email !== user.email || saved.displayName !== user.displayName) await store.putUser(user);
      return user;
    },

    /**
     * Picks the role once. An email is one Cognito account, and an account keeps its
     * first role: asking again, even for the same role, is role_already_set.
     */
    async chooseRole({ caller, body }) {
      const held = await deps.roles.get(caller.id);
      const current = held[0] ?? caller.role;
      if (current) throw new HttpError("role_already_set", `This account is already ${ROLE_NAME[current]}. One email keeps one role.`);
      await deps.roles.add(caller.id, body.role);
      // Two requests at once could both pass the check above: if so, undo ours (the account ends with no role and can pick again).
      if ((await deps.roles.get(caller.id)).length > 1) {
        await deps.roles.remove(caller.id, body.role);
        throw new HttpError("role_already_set", "This account already has a role. One email keeps one role.");
      }
      const user: User = { id: caller.id, role: body.role, email: caller.email, displayName: caller.name ?? caller.email.split("@")[0]! };
      await store.putUser(user);
      return user;
    },

    // ---------- Courses ----------

    ...presentationHandlers(deps, courseFor),

    async createCourse({ caller, body }) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const course: Course = { ...body, id: randomUUID(), ownerId: caller.id, joinCode: joinCode(), createdAt: now() };
        try {
          await store.createCourse(course);
          return course;
        } catch (e) {
          if (!(e instanceof ItemExistsError)) throw e; // join code taken: draw another
        }
      }
      throw new HttpError("internal", "Couldn't find a free join code; try again");
    },

    async listCourses({ caller }) {
      const courses =
        caller.role === "teacher"
          ? await store.listCoursesByOwner(caller.id)
          : (await Promise.all((await store.listEnrolmentsByStudent(caller.id)).map((e) => store.getCourse(e.courseId)))).filter(
              (c): c is Course => c !== undefined,
            );
      return { items: await Promise.all(courses.map((c) => courseSummary(caller, c))) };
    },

    async getCourse({ caller, params }) {
      return courseFor(caller, params.courseId!);
    },

    async joinCourse({ caller, body }) {
      const courseId = await store.findCourseIdByJoinCode(body.joinCode);
      const course = courseId ? await store.getCourse(courseId) : undefined;
      if (!course) throw new HttpError("invalid_join_code", "No course has that join code");
      if (!(await store.getEnrolment(course.id, caller.id))) {
        await store.putEnrolment({ courseId: course.id, studentId: caller.id, joinedAt: now() });
      }
      return course;
    },

    async listCourseExams({ caller, params }) {
      const course = await courseFor(caller, params.courseId!);
      return { items: (await examsIn(caller, course.id)).map((e) => visibleExam(caller, e)) };
    },

    // ---------- Exams ----------

    async createExam({ caller, body }) {
      await courseFor(caller, body.courseId);
      const exam: Exam = { ...body, id: randomUUID(), ownerId: caller.id, resultsReleased: false, createdAt: now() };
      await store.putExam(exam);
      return exam;
    },

    async listExams({ caller }) {
      const courseIds =
        caller.role === "teacher"
          ? (await store.listCoursesByOwner(caller.id)).map((c) => c.id)
          : (await store.listEnrolmentsByStudent(caller.id)).map((e) => e.courseId);
      return { items: (await Promise.all(courseIds.map((id) => examsIn(caller, id)))).flat().map((e) => visibleExam(caller, e)) };
    },

    async getExam({ caller, params }) {
      const exam = await examFor(caller, params.examId!);
      return {
        ...visibleExam(caller, exam),
        acceptingSubmissions: !exam.resultsReleased && (await store.getLatestRubric(exam.id))?.status === "locked",
      };
    },

    async updateExam({ caller, params, body }) {
      const exam = await editableExam(caller, params.examId!);
      for (const k of ["questionPaperKey", "markingSchemeKey"] as const) {
        const key = body[k];
        const purpose = k === "questionPaperKey" ? "question_paper" : "marking_scheme";
        if (key !== undefined && !key.startsWith("uploads/" + exam.id + "/" + purpose + "/"))
          throw new HttpError("validation_failed", `${k} must be a file uploaded to this exam`);
      }
      if ((await store.getLatestRubric(exam.id))?.status === "locked")
        throw new HttpError("rubric_locked", "Create a rubric revision before changing the exam.");
      const next: Exam = { ...exam, ...body };
      await store.putExam(next);
      return next;
    },

    async releaseResults({ caller, params }) {
      const exam = await ownExam(caller, params.examId!);
      const copies = await store.listCopiesByExam(exam.id);
      const rubric = await store.getLatestRubric(exam.id);
      if (rubric?.status !== "locked") throw new HttpError("rubric_not_locked", "Lock the current rubric before release.");
      const results = await resultsOf(exam.id, copies);
      if (
        !copies.length ||
        copies.some((c) => c.status !== "marked") ||
        results.length !== copies.length ||
        results.some((r) => r.flaggedCount > 0 || r.rubricVersion !== rubric?.version)
      )
        throw new HttpError("validation_failed", "Finish marking and review all copies under the same rubric before release.");
      const next = { ...exam, resultsReleased: true };
      await store.putExam(next);
      return next;
    },

    async createUploadUrl({ caller, params, body }) {
      const exam = await examFor(caller, params.examId!);
      if (body.purpose !== "copy" && caller.role !== "teacher")
        throw forbidden("Only the instructor uploads the question paper and marking scheme");
      if (body.sizeBytes > MAX_UPLOAD_BYTES) throw new HttpError("upload_too_large", "The file is too large");
      if (exam.resultsReleased) throw new HttpError("validation_failed", "Submissions are closed.");
      const key = keys.upload(exam.id, body.purpose, randomUUID());
      const uploadUrl = await files.uploadLink(key, body.contentType, body.sizeBytes);
      return { key, uploadUrl, expiresAt: new Date(deps.now().getTime() + 15 * 60_000).toISOString() };
    },

    // ---------- Rubric ----------

    async draftRubric({ caller, params }) {
      const exam = await editableExam(caller, params.examId!);
      if (!exam.questionPaperKey) throw new HttpError("validation_failed", "Upload the question paper first");
      const latest = await store.getLatestRubric(exam.id);
      if (latest?.status === "drafting") throw new HttpError("validation_failed", "Wait for the current draft to finish");
      if (latest?.status === "locked") throw new HttpError("rubric_locked", "The rubric is locked; revise it to make a new version");
      const rubric: Rubric = {
        id: latest?.id ?? randomUUID(),
        examId: exam.id,
        version: latest?.version ?? 1,
        status: "drafting",
        choiceRule: latest?.choiceRule ?? "first_attempted",
        questions: latest?.questions ?? [],
        createdAt: now(),
      };
      await store.putRubric(rubric);
      try {
        await deps.startDraft({ examId: exam.id, version: rubric.version });
      } catch (e) {
        // Never leave the rubric stuck in "drafting": the instructor can retry or write it by hand.
        await store.putRubric({ ...rubric, status: "failed", failReason: "Drafting couldn't start. Try again." });
        throw e;
      }
      return rubric;
    },

    async getRubric({ caller, params }) {
      await ownExam(caller, params.examId!);
      return latestRubric(params.examId!);
    },

    async saveRubric({ caller, params, body }) {
      const exam = await editableExam(caller, params.examId!);
      const latest = await store.getLatestRubric(exam.id);
      if (latest?.status === "drafting") throw new HttpError("validation_failed", "Wait for the current draft to finish");
      if (latest?.status === "locked") throw new HttpError("rubric_locked", "The rubric is locked; revise it to make a new version");
      const draft = Rubric.safeParse({
        id: latest?.id ?? randomUUID(),
        examId: exam.id,
        version: latest?.version ?? 1,
        status: "draft",
        choiceRule: body.choiceRule,
        questions: body.questions,
        createdAt: latest?.createdAt ?? now(),
      });
      if (!draft.success) {
        throw new HttpError(
          "validation_failed",
          "The rubric isn't valid",
          draft.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        );
      }
      await store.putRubric(draft.data);
      return draft.data;
    },

    async lockRubric({ caller, params }) {
      const exam = await editableExam(caller, params.examId!);
      const latest = await latestRubric(exam.id);
      if (latest.status === "locked") return latest;
      if (latest.status !== "draft") throw new HttpError("validation_failed", `A ${latest.status} rubric can't be locked`);
      const total = rubricMaxMarks(latest);
      if (total !== exam.maxMarks)
        throw new HttpError("rubric_total_mismatch", `The rubric adds up to ${total}, but the exam is worth ${exam.maxMarks}`);
      if (latest.questions.some((q) => q.steps.some((s) => s.description === "Enter the marking criteria before locking.")))
        throw new HttpError("validation_failed", "Fill in the missing marking criteria.");
      const locked = Rubric.parse({ ...latest, status: "locked", lockedAt: now() });
      await store.putRubric(locked);
      return locked;
    },

    async reviseRubric({ caller, params }) {
      const exam = await editableExam(caller, params.examId!);
      const latest = await latestRubric(exam.id);
      if (latest.status !== "locked") return latest; // already a draft to edit
      const { lockedAt: _dropped, ...rest } = latest;
      const draft: Rubric = { ...rest, version: latest.version + 1, status: "draft", createdAt: now() };
      await store.putRubric(draft);
      return draft;
    },

    // ---------- Copies ----------

    async createCopy({ caller, params, body }) {
      const exam = await examFor(caller, params.examId!);
      if (exam.resultsReleased) throw new HttpError("validation_failed", "Results have been released. Submissions are closed.");
      if (!body.pdfKey.startsWith(`uploads/${exam.id}/copy/`))
        throw new HttpError("validation_failed", "pdfKey must be a copy uploaded to this exam");
      const anonymous = caller.role === "teacher" && body.anonymous && !body.studentId;
      const studentId = caller.role === "student" ? caller.id : anonymous ? "anon-" + randomUUID() : body.studentId;
      if (!studentId)
        throw new HttpError("validation_failed", "Say which student this copy belongs to", [
          { path: "studentId", message: "Required when an instructor uploads" },
        ]);
      if (caller.role === "teacher" && !anonymous && !(await store.getEnrolment(exam.courseId, studentId)))
        throw new HttpError("validation_failed", "That student hasn't joined this course");
      const rubric = await store.getLatestRubric(exam.id);
      if (rubric?.status !== "locked") throw new HttpError("rubric_not_locked", "The instructor hasn't locked the rubric yet");
      const uploaded = await files.head(body.pdfKey);
      if (!uploaded)
        throw new HttpError("validation_failed", "That file hasn't finished uploading", [{ path: "pdfKey", message: "No file at this key" }]);
      if (uploaded.sizeBytes > MAX_UPLOAD_BYTES) throw new HttpError("upload_too_large", "The file is too large");

      // A repeated submit of the same upload must never launch a second OCR job.
      const id = createHash("sha256")
        .update(JSON.stringify([exam.id, body.pdfKey, caller.id]))
        .digest("hex");
      const number = await store.nextCopyNumber(exam.id);
      const at = now();
      const copy: Copy = {
        id,
        examId: exam.id,
        studentId,
        label: `Copy ${String(number).padStart(2, "0")}`,
        status: "uploaded",
        pdfKey: body.pdfKey,
        pages: [],
        uploadedBy: caller.id,
        uploadedAt: at,
        updatedAt: at,
      };
      try {
        await store.putCopy(copy, true);
      } catch (error) {
        if (!(error instanceof ItemExistsError)) throw error;
        const existing = await store.getCopy(id);
        if (!existing || existing.uploadedBy !== caller.id) throw error;
        return existing;
      }
      await startOrFail(copy, rubric.version);
      return copy;
    },

    async listCopies({ caller, params }) {
      const exam = await ownExam(caller, params.examId!);
      const copies = await store.listCopiesByExam(exam.id);
      return { items: await Promise.all(copies.map((c) => summary(c, exam, false))) };
    },

    async myCopies({ caller }) {
      const copies = await store.listCopiesByStudent(caller.id);
      const exams = new Map<string, Exam | undefined>();
      const items: CopySummary[] = [];
      for (const c of copies) {
        if (!exams.has(c.examId)) exams.set(c.examId, await store.getExam(c.examId));
        const exam = exams.get(c.examId);
        if (exam) items.push(await summary(c, exam, true));
      }
      return { items };
    },

    async getCopy({ caller, params }) {
      const { copy, exam } = await copyFor(caller, params.copyId!);
      const showResult = caller.role === "teacher" || (exam.resultsReleased && copy.status === "marked");
      const expiresAt = new Date(deps.now().getTime() + 15 * 60_000).toISOString();
      const [answers, transcript, result, pageUrls] = await Promise.all([
        store.getAnswers(copy.id),
        getTranscript(files, copy.id).catch(() => undefined), // not read yet
        showResult ? store.getResult(copy.id) : Promise.resolve(undefined),
        Promise.all(copy.pages.map(async (p) => ({ index: p.index, url: await files.downloadLink(p.imageKey), expiresAt }))),
      ]);
      const paper = { copy, pageUrls, answers, ...(transcript ? { transcript } : {}) };
      if (!result) return paper;
      if (caller.role === "teacher") return { ...paper, result };
      const rubric = await store.getLatestLockedRubric(exam.id);
      if (result.flaggedCount || !rubric || rubric.id !== result.rubricId || rubric.version !== result.rubricVersion) return paper;
      const questions = rubric.questions.map(({ id, number, text, topic, steps }) => ({
        id,
        number,
        text,
        topic,
        steps: steps.map(({ id, description, marks }) => ({ id, description, marks })),
      }));
      return { ...paper, result, analysis: { questions, topics: computeHeatmap(rubric, [result], now()).weakTopics } };
    },

    async remarkCopy({ caller, params }) {
      const { copy, exam } = await copyFor(caller, params.copyId!);
      if (exam.resultsReleased) throw new HttpError("validation_failed", "Results have been released.");
      const rubric = await store.getLatestLockedRubric(copy.examId);
      if (!rubric) throw new HttpError("rubric_not_locked", "Lock the rubric first");
      if (!["marked", "needs_review", "failed"].includes(copy.status)) throw new HttpError("validation_failed", "Marking is in progress.");
      if (copy.status !== "failed" && (await store.getResult(copy.id))?.rubricVersion === rubric.version)
        throw new HttpError("validation_failed", "This rubric has already been applied. Review the marks instead.");
      const { failReason: _cleared, ...rest } = copy;
      const next: Copy = { ...rest, status: "uploaded", updatedAt: now() };
      await store.putCopy(next);
      await startOrFail(next, rubric.version);
      return next;
    },

    // ---------- Review ----------

    async reviewStep({ caller, params, body }) {
      const { copy, exam } = await copyFor(caller, params.copyId!);
      if (exam.resultsReleased) throw new HttpError("validation_failed", "Results have been released.");
      if (!["marked", "needs_review"].includes(copy.status)) throw new HttpError("validation_failed", "Wait for grading to finish.");
      const result = await store.getResult(copy.id);
      if (!result) throw new HttpError("validation_failed", "This copy hasn't been marked yet");
      const rubric = await store.getRubric(copy.examId, result.rubricVersion);
      if (!rubric) throw notFound("Rubric");
      const step = rubric.questions.flatMap((q) => q.steps).find((s) => s.id === params.stepId);
      const question = result.questions.find((q) => q.steps.some((s) => s.stepId === params.stepId));
      if (!step || !question) throw notFound("Step");
      if (body.action === "override" && body.marks! > step.marks) {
        throw new HttpError("validation_failed", `This step is worth ${step.marks}`, [{ path: "marks", message: `At most ${step.marks}` }]);
      }

      const review = { ...body, by: caller.id, at: now() };
      const stepMarks = Object.fromEntries(
        result.questions
          .filter((q) => q.attempted)
          .map((q) => [q.questionId, q.steps.map((s) => (s.stepId === params.stepId ? { ...s, review } : s))]),
      );
      const feedback = Object.fromEntries(result.questions.flatMap((q) => (q.feedback && q !== question ? [[q.questionId, q.feedback]] : [])));
      const next: Result = computeResult({
        copyId: copy.id,
        rubric,
        answers: await store.getAnswers(copy.id),
        stepMarks,
        feedback,
        computedAt: now(),
      });
      await store.putResult(next);
      await store.putCopy({ ...copy, status: next.flaggedCount > 0 ? "needs_review" : "marked", updatedAt: now() });
      return next;
    },

    // ---------- Class view and measurement ----------

    async getHeatmap({ caller, params }) {
      const exam = await ownExam(caller, params.examId!);
      const rubric = await store.getLatestLockedRubric(exam.id);
      if (!rubric) throw new HttpError("rubric_not_locked", "Lock the rubric first");
      const marked = (await store.listCopiesByExam(exam.id)).filter((c) => c.status === "marked");
      return computeHeatmap(
        rubric,
        (await resultsOf(exam.id, marked)).filter((r) => !r.flaggedCount),
        now(),
      );
    },

    async saveTeacherMarks({ caller, params, body }) {
      const { copy } = await copyFor(caller, params.copyId!);
      const marks = { copyId: copy.id, examId: copy.examId, ...body, enteredBy: caller.id, enteredAt: now() };
      await store.putTeacherMarks(marks);
      return marks;
    },

    async getAgreement({ caller, params }) {
      const exam = await ownExam(caller, params.examId!);
      const rubric = await store.getLatestLockedRubric(exam.id);
      if (!rubric) throw new HttpError("rubric_not_locked", "Lock the rubric first");
      const copies = await store.listCopiesByExam(exam.id);
      const teacherMarks = (await Promise.all(copies.map((c) => store.getTeacherMarks(c.id)))).filter((t) => t !== undefined);
      return computeAgreement(rubric, await resultsOf(exam.id), teacherMarks, now());
    },
  };
}
