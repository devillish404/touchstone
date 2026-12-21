import { z } from "zod";
import { AddMaterial, CoursePresentation, EditPresentation, Material, PresentationBrief, PresentationInfo } from "./presentation";
import { Id, S3Key, Timestamp } from "./common";
import { Role, User } from "./user";
import { Exam } from "./exam";
import { Course, JoinCode } from "./course";
import { ChoiceRule, Question, Rubric } from "./rubric";
import { Answer, Copy, Transcript } from "./copy";
import { Result, ReviewDecision } from "./marks";
import { AgreementReport, Heatmap, TeacherMarks } from "./analytics";

/**
 * The HTTP API (API Gateway → Lambda). Each endpoint has a request schema
 * (or null) and a response schema. The web app validates responses with
 * these; the Lambdas validate requests with them.
 * Every route needs a Cognito login. "who" says which role may call it; an
 * empty "who" means any login, even one with no role yet (only /me/role).
 */

// ---------- Errors ----------

export const ErrorCode = z.enum([
  "unauthorized", // not logged in
  "role_not_chosen", // logged in, but hasn't picked instructor or student yet (POST /me/role)
  "role_already_set", // tried to pick a role a second time: an account keeps its first role
  "forbidden", // logged in, but not your course, exam or copy
  "not_found",
  "validation_failed", // the request didn't match its schema
  "rubric_not_locked", // tried to mark copies before locking
  "rubric_locked", // tried to edit a locked rubric (make a new version instead)
  "rubric_total_mismatch", // rubric doesn't add up to the exam's maxMarks
  "results_not_released", // student asked for results too early
  "invalid_join_code",
  "upload_too_large",
  "pipeline_failed",
  "internal",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: ErrorCode,
    message: z.string(),
    /** Which fields failed, for validation_failed. */
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

const list = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) });

// ---------- Requests and responses ----------

export const CreateCourseRequest = Course.pick({
  code: true,
  title: true,
  department: true,
  term: true,
  academicYear: true,
  section: true,
});
export type CreateCourseRequest = z.infer<typeof CreateCourseRequest>;

/** Picked once, on first sign-in. One email is one account, and an account keeps its first role. */
export const ChooseRoleRequest = z.object({ role: Role });
export type ChooseRoleRequest = z.infer<typeof ChooseRoleRequest>;

export const JoinCourseRequest = z.object({ joinCode: JoinCode });
export type JoinCourseRequest = z.infer<typeof JoinCourseRequest>;

/** One row of the teacher's course list: counts the API works out. */
export const CourseSummary = z.object({
  course: Course,
  exams: z.int().min(0),
  students: z.int().min(0), // students who joined with the code
});
export type CourseSummary = z.infer<typeof CourseSummary>;

export const CreateExamRequest = Exam.pick({ courseId: true, title: true, kind: true, maxMarks: true });
export type CreateExamRequest = z.infer<typeof CreateExamRequest>;

export const UpdateExamRequest = Exam.pick({
  title: true,
  kind: true,
  maxMarks: true,
  questionPaperKey: true,
  markingSchemeKey: true,
}).partial();
export type UpdateExamRequest = z.infer<typeof UpdateExamRequest>;

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const UploadPurpose = z.enum(["question_paper", "marking_scheme", "copy"]);
export type UploadPurpose = z.infer<typeof UploadPurpose>;

export const UploadUrlRequest = z.object({
  purpose: UploadPurpose,
  fileName: z.string().min(1).max(200),
  contentType: z.literal("application/pdf"),
  sizeBytes: z.int().positive().max(MAX_UPLOAD_BYTES),
});
export type UploadUrlRequest = z.infer<typeof UploadUrlRequest>;

/** The browser PUTs the file straight to S3 with this link, then tells the API the key. */
export const UploadUrlResponse = z.object({
  key: S3Key,
  uploadUrl: z.url(),
  expiresAt: Timestamp,
});
export type UploadUrlResponse = z.infer<typeof UploadUrlResponse>;

/** The teacher's edits. The server keeps the id and makes the version number. */
export const SaveRubricRequest = z.object({
  choiceRule: ChoiceRule,
  questions: z.array(Question).max(100),
});
export type SaveRubricRequest = z.infer<typeof SaveRubricRequest>;

export const CreateCopyRequest = z.object({
  pdfKey: S3Key,
  /** Instructor-only pilot script without a student account. */
  anonymous: z.literal(true).optional(),
  /** Only when a teacher uploads for a student. A student uploading their own copy leaves it out. */
  studentId: Id.optional(),
});
export type CreateCopyRequest = z.infer<typeof CreateCopyRequest>;

/** One row of the teacher's class list. */
export const CopySummary = z.object({
  copy: Copy,
  total: z.number().optional(),
  maxTotal: z.number().optional(),
  rubricVersion: z.int().positive().optional(),
  flaggedCount: z.int().min(0).optional(),
});
export type CopySummary = z.infer<typeof CopySummary>;

/** Everything the review screen and the student report need. */
export const CopyDetail = z.object({
  copy: Copy,
  /** Short-lived links to the page images. */
  pageUrls: z.array(z.object({ index: z.int().min(0), url: z.url(), expiresAt: Timestamp })),
  answers: z.array(Answer),
  transcript: Transcript.optional(),
  analysis: z
    .object({
      questions: z.array(
        z.object({
          id: Id,
          number: Question.shape.number,
          topic: Question.shape.topic,
          text: Question.shape.text,
          steps: z.array(z.object({ id: Id, description: z.string(), marks: z.number() })),
        }),
      ),
      topics: Heatmap.shape.weakTopics,
    })
    .optional(),
  result: Result.optional(), // missing until marked (and, for students, until released)
});
export type CopyDetail = z.infer<typeof CopyDetail>;

export const ReviewRequest = ReviewDecision;
export type ReviewRequest = z.infer<typeof ReviewRequest>;

export const SaveTeacherMarksRequest = TeacherMarks.pick({ marks: true, split: true });
export type SaveTeacherMarksRequest = z.infer<typeof SaveTeacherMarksRequest>;

// ---------- Endpoints ----------

type Endpoint = {
  method: "GET" | "POST" | "PUT" | "PATCH";
  path: string;
  who: readonly ("teacher" | "student")[];
  request: z.ZodType | null;
  response: z.ZodType;
};

const T = ["teacher"] as const;
const S = ["student"] as const;
const TS = ["teacher", "student"] as const;
const ANY_LOGIN = [] as const;

export const endpoints = {
  presentationDesk: { method: "GET", path: "/courses/{courseId}/presentations", who: T, request: null,
    response: z.object({ materials: z.array(Material), decks: z.array(PresentationInfo) }) },
  addMaterial: { method: "POST", path: "/courses/{courseId}/materials", who: T, request: AddMaterial, response: Material },
  materialUpload: { method: "POST", path: "/courses/{courseId}/materials/upload", who: T,
    request: z.object({ sizeBytes: z.int().positive().max(10 * 1024 * 1024) }), response: UploadUrlResponse },
  createPresentation: { method: "POST", path: "/courses/{courseId}/presentations", who: T, request: PresentationBrief, response: CoursePresentation },
  getPresentation: { method: "GET", path: "/courses/{courseId}/presentations/{presentationId}", who: T, request: null, response: CoursePresentation },
  editPresentation: { method: "PUT", path: "/courses/{courseId}/presentations/{presentationId}", who: T, request: EditPresentation, response: CoursePresentation },
  me: { method: "GET", path: "/me", who: TS, request: null, response: User },
  chooseRole: { method: "POST", path: "/me/role", who: ANY_LOGIN, request: ChooseRoleRequest, response: User }, // once; role_already_set after that

  // Courses (one course offering for a term; students join a course with its code)
  createCourse: { method: "POST", path: "/courses", who: T, request: CreateCourseRequest, response: Course },
  listCourses: { method: "GET", path: "/courses", who: TS, request: null, response: list(CourseSummary) }, // teacher: own; student: joined
  getCourse: { method: "GET", path: "/courses/{courseId}", who: TS, request: null, response: Course },
  joinCourse: { method: "POST", path: "/courses/join", who: S, request: JoinCourseRequest, response: Course },
  listCourseExams: { method: "GET", path: "/courses/{courseId}/exams", who: TS, request: null, response: list(Exam) },

  // Exams
  createExam: { method: "POST", path: "/exams", who: T, request: CreateExamRequest, response: Exam },
  listExams: { method: "GET", path: "/exams", who: TS, request: null, response: list(Exam) }, // teacher: own; student: in joined courses, once the rubric is locked
  getExam: {
    method: "GET",
    path: "/exams/{examId}",
    who: TS,
    request: null,
    response: Exam.extend({ acceptingSubmissions: z.boolean().optional() }),
  },
  updateExam: { method: "PATCH", path: "/exams/{examId}", who: T, request: UpdateExamRequest, response: Exam },
  releaseResults: { method: "POST", path: "/exams/{examId}/release", who: T, request: null, response: Exam },

  // Uploads (question paper, marking scheme, copies)
  createUploadUrl: { method: "POST", path: "/exams/{examId}/uploads", who: TS, request: UploadUrlRequest, response: UploadUrlResponse },

  // Rubric
  draftRubric: { method: "POST", path: "/exams/{examId}/rubric/draft", who: T, request: null, response: Rubric }, // returns status "drafting"; poll getRubric
  getRubric: { method: "GET", path: "/exams/{examId}/rubric", who: T, request: null, response: Rubric }, // latest version
  saveRubric: { method: "PUT", path: "/exams/{examId}/rubric", who: T, request: SaveRubricRequest, response: Rubric },
  lockRubric: { method: "POST", path: "/exams/{examId}/rubric/lock", who: T, request: null, response: Rubric },
  reviseRubric: { method: "POST", path: "/exams/{examId}/rubric/revise", who: T, request: null, response: Rubric }, // new draft version from the locked one

  // Copies
  createCopy: { method: "POST", path: "/exams/{examId}/copies", who: TS, request: CreateCopyRequest, response: Copy }, // starts the pipeline
  listCopies: { method: "GET", path: "/exams/{examId}/copies", who: T, request: null, response: list(CopySummary) },
  myCopies: { method: "GET", path: "/me/copies", who: S, request: null, response: list(CopySummary) },
  getCopy: { method: "GET", path: "/copies/{copyId}", who: TS, request: null, response: CopyDetail },
  remarkCopy: { method: "POST", path: "/copies/{copyId}/remark", who: T, request: null, response: Copy }, // after a new rubric version

  // Review: returns the recomputed result, because totals change
  reviewStep: { method: "PUT", path: "/copies/{copyId}/steps/{stepId}/review", who: T, request: ReviewRequest, response: Result },

  // Class view and measurement
  getHeatmap: { method: "GET", path: "/exams/{examId}/heatmap", who: T, request: null, response: Heatmap },
  saveTeacherMarks: { method: "PUT", path: "/copies/{copyId}/teacher-marks", who: T, request: SaveTeacherMarksRequest, response: TeacherMarks },
  getAgreement: { method: "GET", path: "/exams/{examId}/agreement", who: T, request: null, response: AgreementReport },
} as const satisfies Record<string, Endpoint>;

export type EndpointName = keyof typeof endpoints;
