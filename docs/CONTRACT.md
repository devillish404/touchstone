# Contract

The agreement between the web app (`apps/web`) and the API (`apps/api`). The code version is `packages/shared` (Zod schemas, imported by both sides as `@touchstone/shared`). If this file and the code disagree, the code wins; fix this file.

## Version 2 (17 Dec 2026)

Touchstone moved from schools to colleges. This was the one allowed breaking change, made on day 1 before any API stored data: `SCHEMA_VERSION` is now 2. `ClassLevel`, `Subject`, `Language`, `Enrolment`, `Exam.joinCode`, `Exam.subject`, `Exam.classLevel`, `Exam.language` and `POST /exams/join` are gone. `Course` now has a code, title, term and section, `Exam` has a `kind` and a required `courseId`, and papers are English only. From here on, the rules below apply again.

## Rules for changing the contract

1. **Change the schema first**, in its own small pull request, before either side uses the change.
2. **Only add.** New fields are optional. Nothing is renamed or removed, and no meanings change. Stored data and fixtures must stay valid.
3. **Nobody redefines these types locally.** Import them from `@touchstone/shared`.
4. Run `npm run check-fixtures` after any change.

## The big picture

```
User (Cognito: teacher | student; the teacher role is shown as "Instructor"; all mock in the demo)
 │
 Course (owner, code, title, department?, term, academic year, section?, join code)
 ├── CourseEnrolment (student joined with the course's code)
 └── Exam (course, owner, title, kind: quiz | midsem | endsem | assignment | other, maxMarks, question paper, marking scheme?)
      ├── Rubric (version, drafting → draft → locked, choiceRule)
      │     └── Question (number, section, kind, topic, maxMarks, choiceGroup?)
      │           └── Step (kind, description, marks, acceptable[], partialAllowed, source)
      ├── Copy (one student's script: label "Copy 07", status, pages)
      │     ├── Transcript → Word (text, page, line, box, OCR confidence)
      │     ├── Answer (one per question: text, word ids, attempted, order)
      │     └── Result (code only: total, maxTotal, flaggedCount, rubric version)
      │           └── QuestionResult (marks, counted, needsReview, feedback)
      │                 └── StepMark = proposal (AI) + check, marks, flags (code) + review (teacher)
      ├── TeacherMarks → AgreementReport (honest measurement)
      └── Heatmap (lost share per step, weak topics, mistake types)
```

| File | Holds |
| --- | --- |
| `common.ts` | ids, timestamps, marks (0.5 steps), page boxes, thresholds |
| `user.ts` | `User`, `Role` |
| `course.ts` | `Course`, `CourseEnrolment`, `JoinCode`, `Term`, `AcademicYear` |
| `exam.ts` | `Exam`, `ExamKind` |
| `rubric.ts` | `Rubric`, `Question`, `Step`, `ChoiceRule` |
| `copy.ts` | `Copy`, `Page`, `Transcript`, `Word`, `Answer` |
| `model.ts` | what the AI must return: `ModelProposal`, `ModelMarking`, `ModelRubricDraft`, `ModelTranscription`, `ModelSplit`, `ModelFeedback` |
| `marks.ts` | what code decides: `StepMark`, `Flag`, `Review`, `QuestionResult`, `Result` |
| `analytics.ts` | `Heatmap`, `TeacherMarks`, `AgreementReport` |
| `api.ts` | request and response schemas, `endpoints`, `ApiError` |
| `rules.ts` | small helpers both sides need: `rubricMaxMarks`, `finalStepMarks`, `stepNeedsReview` |

## Three layers per mark

| Layer | Who | Where | Can it change the mark? |
| --- | --- | --- | --- |
| `proposal` | AI (Bedrock) | `ModelProposal` | No, it only suggests |
| `check`, `marks`, `flags` | our code | `StepMark` | Yes, by the rules below |
| `review` | teacher | `Review` | Yes, and it wins |

The AI never returns a total. Its schemas have nowhere to put one, and unknown fields are dropped when parsing.

## Marking rules (code)

For each step of each attempted question, in this order:

1. **Parse.** The model's reply must match `ModelMarking`, with one proposal per step and no unknown step ids. Otherwise it's retried once, then the copy fails with `pipeline_failed`.
2. **Evidence.**
   - `quote`: search the answer for it (see "Finding a quote"). If it's not found, the mark is **0** and, if the model had proposed marks, the flag is `quote_not_found`.
   - `none` with marks above 0: the mark is **0**, flag `no_evidence`. *No evidence, no mark.*
   - `region` (e.g. a diagram): keep the marks and flag `region_evidence`. A person must look.
3. **Cap.** If the marks exceed the step's marks, cap them and flag `over_max`.
4. **Verdict.** If the verdict is `none` but marks are above 0, the mark is **0**, flag `verdict_mismatch`. If it's `full` with less than the step's marks, or `partial` with 0 or full marks, flag `verdict_mismatch` and keep the (capped) marks.
5. **Partial.** `partial` on a step with `partialAllowed: false` gets the flag `partial_not_allowed`.
6. **Trust.** If the model's confidence is `medium` or `low`, flag `uncertain`. If any evidence word has an OCR confidence below `MIN_OCR_CONFIDENCE` (0.8), flag `hard_to_read`.

Then:

- **A step's final mark** is the teacher's override if there is one, otherwise the code's mark (`finalStepMarks`).
- **A question's marks** are the sum of its steps' final marks.
- **Not attempted**: no model call, no steps, 0 marks.
- **"OR" choices** (questions sharing a `choiceGroup`): exactly one side is `counted`.
  - `first_attempted` (default): the side with the lowest `Answer.order`. This follows the common evaluation instruction that only the first attempt is marked; the instructor can switch to `best` per rubric.
  - `best`: the side with the most marks (on a tie, the first attempted).
  - If neither side was attempted, the first side in the rubric counts, with 0 marks.
- **Total** is the sum over counted questions. **maxTotal** is `rubricMaxMarks(rubric)`, where each choice group counts once.
- **flaggedCount** is the number of steps with a flag and no review, in **counted** questions (a flag on the side of an "OR" choice that doesn't count changes nothing). If it's above 0 the copy is `needs_review`, otherwise `marked`.
- Results are **recomputed** after every review. Nothing is added up by hand or by a model.

### Finding a quote

1. Normalise both texts: Unicode NFC, lower case, remove all spaces and line breaks (OCR spacing in handwriting is unreliable, so `V=IR` matches `V = IR`), and treat look-alike symbols as the same (`×`/`x`, `−`/`-`, `Ω`/`ohm`, curly/straight quotes, `÷`/`/`).
2. Look for an exact match first.
3. Otherwise try every run of whole words of about the quote's length. The most similar run counts as found if its similarity (by edit distance) is at least `QUOTE_MATCH_THRESHOLD` (0.85).
4. Record the matching word ids (always whole words), so the review screen can highlight them on the scan.

The code is `apps/api/src/marking/`.

## Rubric lifecycle

`drafting` (AI working) → `draft` (teacher edits) → `locked`. Drafting can also end in `failed`.

- A rubric can be locked only if it validates and `rubricMaxMarks` equals `Exam.maxMarks` (otherwise the error is `rubric_total_mismatch`).
- A locked rubric is never edited (`rubric_locked`). `POST /rubric/revise` makes a new draft **version**. Copies marked earlier keep their old version until they're re-marked.
- Steps carry a `source` (`scheme`, `ai_suggested` or `teacher`), so the teacher can see what the AI added.

## Copy lifecycle

`uploaded` → `reading` → `marking` → `needs_review` → `marked`. Any stage can end in `failed`, with a `failReason`.

1. The student (or the teacher, for them) asks for an upload link. The browser PUTs the PDF straight to S3.
2. `POST /exams/{examId}/copies` with the key starts the Step Functions pipeline (the PDF must already be in S3, or the call fails with `validation_failed`). Copies are labelled in upload order: "Copy 01", "Copy 02"…. If the pipeline can't start, the copy is saved as `failed` and the call returns `pipeline_failed`; re-mark it to try again. The pipeline: PDF to page images → read → split → mark each question → check → total.

## Who sees what

- A **course** is one college course offering for one term, e.g. "EEE101 Electrical Sciences, Semester 1, 2026-27, Section 2". It holds that course's quizzes and exams (mid-sem, end-sem). Every exam belongs to a course (`Exam.courseId`). Answer books are in English.
- A **teacher** (instructor) sees only courses and exams they own, and every copy in them.
- A **student** joins a **course** once with its 6-character join code, and then sees every exam in it. They can upload their own copy to each exam and see only that copy, and its result only after the teacher has **released** that exam's results (otherwise `results_not_released`).

## API

All routes need a Cognito login. Send the **ID token** (not the access token) as `Authorization: Bearer <token>`: only the ID token carries the email the API needs. The role is the person's Cognito group, `teacher` or `student`. A new login has neither: every route except `POST /me/role` answers `role_not_chosen` (403) until the person picks one there. The choice is made once: one email is one account, and an account keeps its first role (`role_already_set`, 409, after that). After choosing, refresh the ID token so it carries the group. No login at all gets `unauthorized` (401). The full list, with request and response schemas, is `endpoints` in `api.ts`. Every error has the shape `{ "error": { "code", "message", "issues"? } }`, and the codes are listed in `ErrorCode`.

| Call | Who | Sends → Gets |
| --- | --- | --- |
| `GET /me` | both | → `User` |
| `POST /courses` | teacher | `CreateCourseRequest` → `Course` |
| `GET /courses` | both | → own (teacher) or joined (student) `CourseSummary[]` |
| `GET /courses/{courseId}` | both | → `Course` |
| `POST /courses/join` | student | `{ joinCode }` → `Course` |
| `GET /courses/{courseId}/exams` | both | → `Exam[]` |
| `POST /exams` | teacher | `CreateExamRequest` (`courseId`, title, kind, maxMarks) → `Exam` |
| `GET /exams` | both | → own (teacher) or in joined courses (student) |
| `GET /exams/{examId}` | both | → `Exam` |
| `PATCH /exams/{examId}` | teacher | `UpdateExamRequest` → `Exam` |
| `POST /exams/{examId}/release` | teacher | → `Exam` |
| `POST /exams/{examId}/uploads` | both | `UploadUrlRequest` → `{ key, uploadUrl, expiresAt }` |
| `POST /exams/{examId}/rubric/draft` | teacher | → `Rubric` (`drafting`; poll `GET`) |
| `GET /exams/{examId}/rubric` | teacher | → latest `Rubric` |
| `PUT /exams/{examId}/rubric` | teacher | `SaveRubricRequest` → `Rubric` |
| `POST /exams/{examId}/rubric/lock` | teacher | → `Rubric` |
| `POST /exams/{examId}/rubric/revise` | teacher | → new draft `Rubric` |
| `POST /exams/{examId}/copies` | both | `CreateCopyRequest` → `Copy` (starts the pipeline) |
| `GET /exams/{examId}/copies` | teacher | → `CopySummary[]` |
| `GET /me/copies` | student | → `CopySummary[]` |
| `GET /copies/{copyId}` | both | → `CopyDetail` (pages, answers, result) |
| `POST /copies/{copyId}/remark` | teacher | → `Copy` |
| `PUT /copies/{copyId}/steps/{stepId}/review` | teacher | `ReviewRequest` → recomputed `Result` |
| `GET /exams/{examId}/heatmap` | teacher | → `Heatmap` |
| `PUT /copies/{copyId}/teacher-marks` | teacher | `SaveTeacherMarksRequest` → `TeacherMarks` |
| `GET /exams/{examId}/agreement` | teacher | → `AgreementReport` |

## Measuring honestly

For real answer books already evaluated by hand, the instructor's paper marks are typed in per question (`TeacherMarks`). Each copy is put in `tune` or `test` **before** marking. Prompts may be improved on `tune` copies only. The number we report comes from `test` copies: exact match, within ±1 mark, and mean difference, overall and per question.

## Privacy

- The only real data is the answer scripts. Every account, name and email is mock data.
- **Scans start after the cover page**, so no name, roll number or student ID is ever uploaded. Copies are known by a `label` such as "Copy 07".
- Real scans live only in the private S3 bucket. They are never put in the repo, the video or `fixtures/`.

## Fixtures

`fixtures/<name>/` holds one synthetic exam: `exam.json`, `rubric.json`, `copy.json`, `transcript.json`, `answers.json` and `result.json`. Also `course.json` (the course the exam is in). Optional: `users.json` (mock accounts), `enrolments.json` (who joined the course) and `more-exams.json` (its other exams, with no copies yet). Each file is `{ "schemaVersion": 1, "data": … }`. `npm run check-fixtures` validates them and re-checks every total with the rules above. Fixture mode runs the app on these files with no AWS.

## Not in the contract yet

"Fix my answer" and the revision plan. They will be **added** as new schemas, without changing anything above.
