/**
 * Checks every fixture against the contract, then checks that the numbers
 * hang together (the same rules the API applies). Run from the repo root:
 *   npm run check-fixtures
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import {
  Answer,
  Copy,
  Course,
  CourseEnrolment,
  Exam,
  Result,
  Rubric,
  SCHEMA_VERSION,
  Transcript,
  User,
  finalStepMarks,
  rubricMaxMarks,
  stepNeedsReview,
} from "../src/index";

const fixturesRoot = resolve(import.meta.dirname, "../../../fixtures");

const schemas = {
  "exam.json": Exam,
  "rubric.json": Rubric,
  "copy.json": Copy,
  "transcript.json": Transcript,
  "answers.json": z.array(Answer),
  "result.json": Result,
} as const;

const problems: string[] = [];
const fail = (where: string, message: string) => problems.push(`${where}: ${message}`);

function load<T extends z.ZodType>(dir: string, file: string, schema: T): z.infer<T> | undefined {
  const where = `${dir}/${file}`;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(join(fixturesRoot, dir, file), "utf8"));
  } catch (e) {
    fail(where, `can't read: ${(e as Error).message}`);
    return undefined;
  }
  const wrapper = z.object({ schemaVersion: z.literal(SCHEMA_VERSION), data: z.unknown() }).safeParse(raw);
  if (!wrapper.success) {
    for (const issue of wrapper.error.issues) fail(where, `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    return undefined;
  }
  const parsed = schema.safeParse(wrapper.data.data);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) fail(where, `data.${issue.path.join(".")}: ${issue.message}`);
    return undefined;
  }
  return parsed.data as z.infer<T>;
}

for (const dir of readdirSync(fixturesRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const exam = load(dir, "exam.json", schemas["exam.json"]);
  const rubric = load(dir, "rubric.json", schemas["rubric.json"]);
  const copy = load(dir, "copy.json", schemas["copy.json"]);
  const transcript = load(dir, "transcript.json", schemas["transcript.json"]);
  const answers = load(dir, "answers.json", schemas["answers.json"]);
  const result = load(dir, "result.json", schemas["result.json"]);
  if (!exam || !rubric || !copy || !transcript || !answers || !result) continue;

  // users.json is optional: mock accounts for the demo.
  if (existsSync(join(fixturesRoot, dir, "users.json"))) {
    const users = load(dir, "users.json", z.array(User));
    const ids = new Set(users?.map((u) => u.id));
    if (users && !ids.has(exam.ownerId)) fail(dir, `exam owner ${exam.ownerId} is not in users.json`);
    if (users && !ids.has(copy.studentId)) fail(dir, `student ${copy.studentId} is not in users.json`);
  }

  // course.json, enrolments.json and more-exams.json are optional: the course the exam sits in,
  // who joined it, and its other exams (set up, but with no copies yet).
  if (existsSync(join(fixturesRoot, dir, "course.json"))) {
    const course = load(dir, "course.json", Course);
    const enrolments = existsSync(join(fixturesRoot, dir, "enrolments.json"))
      ? load(dir, "enrolments.json", z.array(CourseEnrolment))
      : [];
    const more = existsSync(join(fixturesRoot, dir, "more-exams.json")) ? load(dir, "more-exams.json", z.array(Exam)) : [];
    if (course) {
      const all = [exam, ...(more ?? [])];
      for (const e of all) {
        if (e.courseId !== course.id) fail(dir, `exam ${e.id} is not in course ${course.id}`);
        if (e.ownerId !== course.ownerId) fail(dir, `exam ${e.id} has a different owner from its course`);
        if (e.subject !== course.subject || e.classLevel !== course.classLevel) {
          fail(dir, `exam ${e.id} doesn't match its course's subject and class`);
        }
      }
      if (new Set(all.map((e) => e.id)).size !== all.length) fail(dir, "duplicate exam ids");
      const codes = [course.joinCode, ...all.map((e) => e.joinCode)];
      if (new Set(codes).size !== codes.length) fail(dir, "join codes must be unique");
      for (const en of enrolments ?? []) if (en.courseId !== course.id) fail(dir, `enrolment for unknown course ${en.courseId}`);
      if (!(enrolments ?? []).some((en) => en.studentId === copy.studentId)) {
        fail(dir, `student ${copy.studentId} uploaded a copy but hasn't joined the course`);
      }
    }
  }

  if (rubricMaxMarks(rubric) !== exam.maxMarks) {
    fail(dir, `rubric adds up to ${rubricMaxMarks(rubric)}, exam is worth ${exam.maxMarks}`);
  }

  const wordIds = new Set(transcript.words.map((w) => w.id));
  for (const a of answers) {
    for (const id of a.wordIds) if (!wordIds.has(id)) fail(dir, `answer ${a.questionId} points to missing word ${id}`);
  }

  const questions = new Map(rubric.questions.map((q) => [q.id, q]));
  let total = 0;
  let maxTotal = 0;
  let flagged = 0;
  const countedGroups = new Set<string>();
  for (const qr of result.questions) {
    const q = questions.get(qr.questionId);
    if (!q) {
      fail(dir, `result has unknown question ${qr.questionId}`);
      continue;
    }
    if (qr.maxMarks !== q.maxMarks) fail(dir, `${q.id}: maxMarks ${qr.maxMarks} ≠ rubric ${q.maxMarks}`);

    const stepIds = new Set(q.steps.map((s) => s.id));
    let marks = 0;
    for (const sm of qr.steps) {
      const step = q.steps.find((s) => s.id === sm.stepId);
      if (!step || !stepIds.has(sm.stepId)) {
        fail(dir, `${q.id}: unknown step ${sm.stepId}`);
        continue;
      }
      if (sm.marks > step.marks) fail(dir, `${sm.stepId}: ${sm.marks} marks, step is worth ${step.marks}`);
      if (sm.marks > 0 && !sm.check.found) fail(dir, `${sm.stepId}: marks given without evidence found`);
      for (const id of sm.check.wordIds) if (!wordIds.has(id)) fail(dir, `${sm.stepId}: evidence word ${id} missing`);
      marks += finalStepMarks(sm);
      if (stepNeedsReview(sm)) flagged += 1;
    }
    if (marks !== qr.marks) fail(dir, `${q.id}: step marks add up to ${marks}, result says ${qr.marks}`);
    const needsReview = qr.steps.some(stepNeedsReview);
    if (needsReview !== qr.needsReview) fail(dir, `${q.id}: needsReview should be ${needsReview}`);

    if (qr.counted) {
      if (q.choiceGroup) {
        if (countedGroups.has(q.choiceGroup)) fail(dir, `choice group ${q.choiceGroup} counted twice`);
        countedGroups.add(q.choiceGroup);
      }
      total += qr.marks;
      maxTotal += qr.maxMarks;
    }
  }
  if (total !== result.total) fail(dir, `total should be ${total}, result says ${result.total}`);
  if (maxTotal !== result.maxTotal) fail(dir, `maxTotal should be ${maxTotal}, result says ${result.maxTotal}`);
  if (flagged !== result.flaggedCount) fail(dir, `flaggedCount should be ${flagged}, result says ${result.flaggedCount}`);

  if (problems.length === 0) console.log(`✓ ${dir}: ${result.total}/${result.maxTotal}, ${flagged} mark(s) for review`);
}

if (problems.length > 0) {
  console.error(`✗ ${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
