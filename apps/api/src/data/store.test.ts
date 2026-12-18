import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Rubric } from "@touchstone/shared";
import { answers, copy, course, exam, markSample, rubric, transcript } from "../testing/sample";
import { MemoryFiles, getTranscript, putTranscript } from "./files";
import { Store } from "./store";
import { ItemExistsError, MemoryTable } from "./table";

const fresh = () => new Store(new MemoryTable());

describe("Store", () => {
  test("courses: saved, listed by owner, found by join code", async () => {
    const store = fresh();
    await store.createCourse(course);
    assert.deepEqual(await store.getCourse(course.id), course);
    assert.deepEqual(await store.listCoursesByOwner(course.ownerId), [course]);
    assert.equal(await store.findCourseIdByJoinCode(course.joinCode), course.id);
  });

  test("a join code can only be used by one course", async () => {
    const store = fresh();
    await store.createCourse(course);
    await assert.rejects(store.createCourse({ ...course, id: "other" }), ItemExistsError);
  });

  test("enrolments: by course and by student", async () => {
    const store = fresh();
    const e = { courseId: course.id, studentId: "s1", joinedAt: "2026-12-18T10:00:00Z" };
    await store.putEnrolment(e);
    assert.deepEqual(await store.listEnrolmentsByCourse(course.id), [e]);
    assert.deepEqual(await store.listEnrolmentsByStudent("s1"), [e]);
    assert.equal(await store.getEnrolment(course.id, "s2"), undefined);
  });

  test("rubric versions: latest, and latest locked", async () => {
    const store = fresh();
    await store.putRubric(rubric); // v1, locked
    const v2 = { ...rubric, version: 2, status: "draft" as const, lockedAt: undefined };
    delete (v2 as Partial<Rubric>).lockedAt;
    await store.putRubric(v2);
    assert.equal((await store.getLatestRubric(exam.id))?.version, 2);
    assert.equal((await store.getLatestLockedRubric(exam.id))?.version, 1);
  });

  test("copies: by exam and by student; updateCopy saves the change", async () => {
    const store = fresh();
    await store.putExam(exam);
    await store.putCopy(copy);
    assert.deepEqual(await store.listCopiesByExam(exam.id), [copy]);
    assert.deepEqual(await store.listCopiesByStudent(copy.studentId), [copy]);
    await store.updateCopy(copy.id, (c) => ({ ...c, status: "marking" }));
    assert.equal((await store.getCopy(copy.id))?.status, "marking");
  });

  test("answers, question marks and results round-trip", async () => {
    const store = fresh();
    const result = markSample();
    await store.putAnswers(copy.id, answers);
    assert.deepEqual(await store.getAnswers(copy.id), answers);
    const q = result.questions[0]!;
    await store.putQuestionMarks(copy.id, { questionId: q.questionId, rubricVersion: 1, steps: q.steps });
    assert.equal((await store.listQuestionMarks(copy.id)).length, 1);
    await store.putResult(result);
    assert.deepEqual(await store.getResult(copy.id), result);
  });

  test("a bad item fails on read instead of reaching the web app", async () => {
    const table = new MemoryTable();
    await table.put({ pk: "EXAM#x", sk: "META", data: { id: "x" } });
    await assert.rejects(new Store(table).getExam("x"));
  });
});

describe("Files", () => {
  test("transcripts round-trip as checked JSON", async () => {
    const files = new MemoryFiles();
    await putTranscript(files, transcript);
    assert.deepEqual(await getTranscript(files, transcript.copyId), transcript);
  });
});
