"use client";

import { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/logo";
import { ModeToggle } from "@/components/mode-toggle";
import { connect, signIn } from "./client";
import {
  finalStepMarks,
  type User,
  type Exam,
  type CopySummary,
  type CourseSummary,
  type Rubric,
  type Question,
  type CopyDetail,
  type Heatmap,
} from "@touchstone/shared";
import "./live.css";

const value = (d: FormData, name: string) => String(d.get(name) ?? "").trim();
const file = (d: FormData, name: string) => d.get(name) as File;
function blank(number: number): Question {
  const id = crypto.randomUUID();
  return {
    id,
    number: String(number),
    kind: "short",
    text: "",
    topic: "",
    maxMarks: 1,
    steps: [{ id: id + "-s1", description: "", marks: 1, acceptable: [], partialAllowed: false, source: "teacher", kind: "answer" }],
  };
}

export default function Classroom() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User>();
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [exam, setExam] = useState<Exam>();
  const [accepting, setAccepting] = useState(false);
  const [rubric, setRubric] = useState<Rubric>();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [copies, setCopies] = useState<CopySummary[]>([]);
  const [detail, setDetail] = useState<CopyDetail>();
  const [stats, setStats] = useState<Heatmap>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const instructor = user?.role === "teacher";
  const { call, upload } = connect(token);
  const locked = rubric?.status === "locked";
  const ids = { examId: exam?.id ?? "" };
  const editable = instructor && !exam?.resultsReleased;
  const course = courses.find((x) => x.course.id === exam?.courseId)?.course;
  const pending = copies.some(({ copy }) => !["marked", "needs_review", "failed"].includes(copy.status)) || rubric?.status === "drafting";
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const leave = () => !dirty || window.confirm("Discard your unsaved rubric changes?");
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function submit(action: (data: FormData) => Promise<void>) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      void run(() => action(data));
    };
  }
  async function home(auth = token) {
    const api = connect(auth);
    const [me, classes, papers] = await Promise.all([api.call("me"), api.call("listCourses"), api.call("listExams")]);
    setToken(auth);
    setUser(me);
    setCourses(classes.items);
    setExams(papers.items);
    setExam(undefined);
    setDetail(undefined);
    setDirty(false);
  }
  async function open(item: Exam) {
    const params = { examId: item.id };
    const fresh = await call("getExam", params);
    const r = instructor
      ? await call("getRubric", params).catch((e) => {
          if (e.message !== "No rubric") throw e;
          return undefined;
        })
      : undefined;
    const list = instructor ? await call("listCopies", params) : await call("myCopies");
    const report = r?.status === "locked" ? await call("getHeatmap", params) : undefined;
    setAccepting(fresh.acceptingSubmissions === true);
    setExam(fresh);
    setRubric(r);
    setQuestions(r?.questions ?? []);
    setDirty(false);
    setStats(report);
    setCopies(list.items.filter((c) => c.copy.examId === item.id));
    setDetail(undefined);
  }
  useEffect(() => {
    if (!pending || busy || dirty || detail || !exam) return;
    const timer = setTimeout(() => void run(() => open(exam)), 6000);
    return () => clearTimeout(timer);
  });
  function change(next: Question[]) {
    setQuestions(next);
    setDirty(true);
  }
  function patch(i: number, fields: Partial<Question>) {
    change(questions.map((q, j) => (i === j ? { ...q, ...fields } : q)));
  }
  async function save(lock: boolean) {
    if (!exam) return;
    if (lock && !window.confirm("Lock this version for marking? Check the set, units and all marks first.")) return;
    const next = questions.map((q) => ({ ...q, maxMarks: q.steps.reduce((s, a) => s + a.marks, 0) }));
    await call("saveRubric", ids, { questions: next, choiceRule: rubric?.choiceRule ?? "first_attempted" });
    if (lock) await call("lockRubric", ids);
    await open(exam);
  }
  return (
    <main className="classroom">
      <header>
        <Link href="/">
          <Wordmark />
        </Link>
        <div className="line">
          <ModeToggle />
          {user ? (
            <button
              className="quiet"
              onClick={() => {
                if (leave()) location.reload();
              }}
            >
              Sign out
            </button>
          ) : (
            <Link href="/sign-in">Explore demo</Link>
          )}
        </div>
      </header>
      <div className="status" aria-live="polite">
        {busy ? (
          "Updating classroom…"
        ) : error ? (
          <p role="alert" className="text-redpen">
            {error}
          </p>
        ) : null}
      </div>
      <fieldset disabled={busy}>
        {!user ? (
          <div className="login">
            <p className="eyebrow">Private classroom</p>
            <h1>Sign in to your course</h1>
            <p>Use the account issued for the pilot. The demo has a separate set of sample papers.</p>
            <form onSubmit={submit(async (d) => home(await signIn(value(d, "email"), String(d.get("password")))))}>
              <label>
                Email
                <input name="email" required type="email" autoComplete="username" spellCheck={false} />
              </label>
              <label>
                Password
                <input name="password" required type="password" autoComplete="current-password" />
              </label>
              <button>Sign in</button>
            </form>
          </div>
        ) : !exam ? (
          <>
            <p className="eyebrow">
              {instructor ? "Instructor" : "Student"} · {user.displayName}
            </p>
            <h1>My courses</h1>
            {courses.map(({ course: c, students }) => (
              <section key={c.id}>
                <div className="line">
                  <div>
                    <span className="eyebrow">
                      {c.code} · {c.academicYear} · {c.term.replace("_", " ")} {c.section}
                    </span>
                    <h2>{c.title}</h2>
                  </div>
                  {instructor && (
                    <span>
                      {students} enrolled · Join code <strong className="stamp">{c.joinCode}</strong>
                    </span>
                  )}
                </div>
                {exams
                  .filter((e) => e.courseId === c.id)
                  .map((e) => (
                    <div className="row line" key={e.id}>
                      <button className="quiet" onClick={() => run(() => open(e))}>
                        {e.title}
                      </button>
                      <span>
                        {e.maxMarks} marks · {e.resultsReleased ? "Results released" : "In progress"}
                      </span>
                    </div>
                  ))}
                {instructor && (
                  <details>
                    <summary>Add an exam</summary>
                    <form
                      onSubmit={submit(async (d) => {
                        const created = await call(
                          "createExam",
                          {},
                          { courseId: c.id, title: value(d, "title"), maxMarks: Number(d.get("marks")), kind: value(d, "kind") },
                        );
                        await open(created);
                      })}
                    >
                      <label>
                        Exam title
                        <input name="title" required />
                      </label>
                      <label>
                        Type
                        <select name="kind">
                          <option value="quiz">Quiz</option>
                          <option value="midsem">Mid-semester</option>
                          <option value="endsem">End-semester</option>
                          <option value="assignment">Assignment</option>
                        </select>
                      </label>
                      <label>
                        Total marks
                        <input name="marks" type="number" min=".5" step=".5" required />
                      </label>
                      <button>Create exam</button>
                    </form>
                  </details>
                )}
              </section>
            ))}
            <section>
              <h2>{instructor ? "Create a course" : "Join a course"}</h2>
              {instructor ? (
                <form
                  onSubmit={submit(async (d) => {
                    await call(
                      "createCourse",
                      {},
                      {
                        code: value(d, "code"),
                        title: value(d, "title"),
                        academicYear: value(d, "year"),
                        term: value(d, "term"),
                        section: value(d, "section") || undefined,
                      },
                    );
                    await home();
                  })}
                >
                  <label>
                    Code
                    <input name="code" required />
                  </label>
                  <label>
                    Course title
                    <input name="title" required />
                  </label>
                  <label>
                    Year
                    <input name="year" defaultValue="2026-27" required />
                  </label>
                  <label>
                    Term
                    <select name="term">
                      <option value="semester_1">Semester 1</option>
                      <option value="semester_2">Semester 2</option>
                      <option value="summer">Summer</option>
                    </select>
                  </label>
                  <label>
                    Section
                    <input name="section" />
                  </label>
                  <button>Create course</button>
                </form>
              ) : (
                <form
                  onSubmit={submit(async (d) => {
                    await call("joinCourse", {}, { joinCode: value(d, "join").toUpperCase() });
                    await home();
                  })}
                >
                  <label>
                    Six-character join code
                    <input name="join" maxLength={6} required spellCheck={false} />
                  </label>
                  <button>Join course</button>
                </form>
              )}
            </section>
          </>
        ) : (
          <>
            <div className="line">
              <button className="quiet" onClick={() => leave() && run(() => home())}>
                All courses
              </button>
              <button className="quiet" onClick={() => leave() && run(() => open(exam))}>
                Refresh exam
              </button>
            </div>
            <p className="eyebrow">
              {course?.code} · {course?.title} · {exam.maxMarks} marks
            </p>
            <h1>{exam.title}</h1>
            <p className="notice">
              Use synthetic English PDFs without names or IDs. Start each answer on a new line with Q1, Q2 and so on. AI suggests marks for short
              explanations. The instructor checks them before release.
            </p>
            {instructor && !locked && rubric?.status !== "drafting" && editable && (
              <section>
                <h2>Prepare the marking scheme</h2>
                <p>
                  Use one set per exam. Number questions and solutions alike, for example “1. Find the current (2 marks)”. Check each extracted
                  line before locking. For open responses, write one checkable statement per criterion, such as “Plants release oxygen.” Split
                  partial credit into separate criteria.
                </p>
                <form
                  onSubmit={submit(async (d) => {
                    if (!leave()) return;
                    const questionPaperKey = await upload(exam.id, "question_paper", file(d, "paper"));
                    const markingSchemeKey = await upload(exam.id, "marking_scheme", file(d, "key"));
                    await call("updateExam", ids, { questionPaperKey, markingSchemeKey });
                    await call("draftRubric", ids);
                    await open(exam);
                  })}
                >
                  <label>
                    Question paper, up to 8 pages
                    <input type="file" accept="application/pdf" name="paper" required />
                  </label>
                  <label>
                    Solution, up to 8 pages
                    <input type="file" accept="application/pdf" name="key" required />
                  </label>
                  <button>Draft with OCR</button>
                </form>
                {rubric?.status === "failed" && <p role="alert">The draft failed. {rubric.failReason} You can enter the rubric below.</p>}
                {questions.map((q, i) => (
                  <article key={q.id}>
                    <div className="line">
                      <h3>Question {q.number}</h3>
                      <button className="quiet" onClick={() => change(questions.filter((_, j) => j !== i))}>
                        Remove question
                      </button>
                    </div>
                    <div className="fields">
                      <label>
                        Number
                        <input value={q.number} onChange={(e) => patch(i, { number: e.target.value })} />
                      </label>
                      <label>
                        Topic
                        <input value={q.topic} onChange={(e) => patch(i, { topic: e.target.value })} />
                      </label>
                      <label>
                        Type
                        <select value={q.kind} onChange={(e) => patch(i, { kind: e.target.value as Question["kind"], exactAnswers: undefined })}>
                          {["short", "mcq", "numerical", "long", "case_based", "other"].map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label>
                      Question
                      <textarea value={q.text} onChange={(e) => patch(i, { text: e.target.value })} />
                    </label>
                    {q.steps.map((s, j) => {
                      const revise = (p: Partial<typeof s>) =>
                        patch(i, { steps: q.steps.map((a, k) => (j === k ? { ...a, ...p, source: "teacher" } : a)) });
                      return (
                        <div className="fields" key={s.id}>
                          <label>
                            Criterion {j + 1}
                            <input value={s.description} onChange={(e) => revise({ description: e.target.value })} />
                          </label>
                          {!q.exactAnswers && q.kind !== "mcq" && q.kind !== "numerical" && (
                            <label>
                              Alternative wording (up to two, separated by |)
                              <input
                                value={s.acceptable.join("|")}
                                onChange={(e) => revise({ acceptable: e.target.value ? e.target.value.split("|") : [] })}
                              />
                            </label>
                          )}
                          <label style={{ flex: "0 1 6rem" }}>
                            Marks
                            <input
                              type="number"
                              min=".5"
                              step=".5"
                              value={s.marks || ""}
                              onChange={(e) => revise({ marks: Number(e.target.value) })}
                            />
                          </label>
                          <label style={{ flex: "0 1 9rem" }}>
                            Partial credit
                            <select
                              value={s.partialAllowed ? "yes" : "no"}
                              onChange={(e) => {
                                patch(i, {
                                  exactAnswers: undefined,
                                  steps: q.steps.map((a, k) => (j === k ? { ...a, partialAllowed: e.target.value === "yes" } : a)),
                                });
                              }}
                            >
                              <option>no</option>
                              <option>yes</option>
                            </select>
                          </label>
                          {q.steps.length > 1 && (
                            <button className="quiet" onClick={() => patch(i, { steps: q.steps.filter((_, k) => k !== j) })}>
                              Remove step
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {["short", "numerical", "mcq"].includes(q.kind) && q.steps.length === 1 && !q.steps[0]!.partialAllowed && (
                      <label>
                        Exact answers, separated by |.{" "}
                        {q.kind === "short" ? "Leave blank for AI suggestions." : "Leave blank for instructor review."}
                        <input
                          value={q.exactAnswers?.join("|") ?? ""}
                          onChange={(e) => patch(i, { exactAnswers: e.target.value ? e.target.value.split("|") : undefined })}
                        />
                      </label>
                    )}
                    <button
                      className="quiet"
                      onClick={() =>
                        patch(i, { exactAnswers: undefined, steps: [...q.steps, { ...blank(0).steps[0]!, id: crypto.randomUUID() }] })
                      }
                    >
                      Add criterion
                    </button>
                  </article>
                ))}
                <div className="line">
                  <button className="quiet" onClick={() => change([...questions, blank(questions.length + 1)])}>
                    Add question
                  </button>
                  {!!questions.length && (
                    <>
                      <span>
                        {questions.flatMap((q) => q.steps).reduce((n, s) => n + s.marks, 0)} of {exam.maxMarks} marks
                      </span>
                      <button onClick={() => run(() => save(false))}>Save draft</button>
                      <button onClick={() => run(() => save(true))}>Save and lock</button>
                    </>
                  )}
                </div>
              </section>
            )}
            {rubric?.status === "drafting" && <p role="status">Reading the paper and solution…</p>}
            {locked && (
              <details>
                <summary>Locked rubric · Version {rubric?.version}</summary>
                {questions.map((q) => (
                  <div className="row" key={q.id}>
                    <b>
                      {q.number}. {q.text}
                    </b>
                    {q.steps.map((s) => (
                      <p key={s.id}>
                        {s.description} ({s.marks})
                      </p>
                    ))}
                    {q.exactAnswers && <p>Key · {q.exactAnswers.join(" or ")}</p>}
                  </div>
                ))}
                {editable && (
                  <button
                    onClick={() =>
                      run(async () => {
                        await call("reviseRubric", ids);
                        await open(exam);
                      })
                    }
                  >
                    Create revision
                  </button>
                )}
              </details>
            )}
            {stats && (
              <section>
                <span className="eyebrow">Class performance</span>
                <h2>
                  {stats.copies} reviewed of {copies.length} submitted
                </h2>
                {stats.copies > 0 ? (
                  <>
                    {stats.mean !== undefined && (
                      <p className="stamp">
                        Class mean · {stats.mean} / {exam.maxMarks}
                      </p>
                    )}
                    <p>Bars show the percentage of available marks lost on each criterion. Pending reviews are excluded.</p>
                    {stats.weakTopics.map((t) => (
                      <p key={t.topic}>
                        <strong>{t.topic}</strong> · {t.lostMarks} of {t.maxMarks} marks lost
                      </p>
                    ))}
                    {stats.cells
                      .filter((c) => c.copies > 0)
                      .sort((a, b) => b.lost - a.lost)
                      .map((c) => {
                        const step = questions.find((q) => q.id === c.questionId)?.steps.find((s) => s.id === c.stepId);
                        return (
                          <div key={c.stepId}>
                            <div className="line">
                              <span>
                                {c.topic} · {step?.description} ({c.copies} scripts)
                              </span>
                              <b>{Math.round(c.lost * 100)}%</b>
                            </div>
                            <div className="meter">
                              <span style={{ width: c.lost * 100 + "%" }} />
                            </div>
                          </div>
                        );
                      })}
                    {stats.mistakes.map((m) => (
                      <p key={m.mistake}>
                        {m.mistake.replaceAll("_", " ")} · {m.steps} steps · {m.lostMarks} marks lost
                      </p>
                    ))}
                    {stats.cells.some((c) => c.lost > 0) && (
                      <p className="notice">Start revision with {stats.weakTopics[0]?.topic}. Review the steps with the largest losses above.</p>
                    )}
                  </>
                ) : (
                  <p>Class statistics appear once there are reviewed scripts.</p>
                )}
              </section>
            )}
            {!exam.resultsReleased && !instructor && !accepting && (
              <p>The instructor is preparing the marking scheme. Submissions will open when it is locked.</p>
            )}
            {!exam.resultsReleased && accepting && (instructor || copies.every((c) => c.copy.status === "failed")) && (
              <form
                onSubmit={submit(async (d) => {
                  for (const f of d.getAll("scripts") as File[]) {
                    const pdfKey = await upload(exam.id, "copy", f);
                    await call("createCopy", ids, instructor ? { pdfKey, anonymous: true } : { pdfKey });
                  }
                  await open(exam);
                })}
              >
                <label>
                  {instructor ? "Anonymous scripts, one PDF per student" : "My answer script"} · 20 pages per PDF
                  <input type="file" name="scripts" accept="application/pdf" multiple={instructor} required />
                </label>
                <button>Submit for grading</button>
              </form>
            )}
            {(locked || !instructor) && (
              <section>
                <h2>{instructor ? "Review scripts" : "My submissions"}</h2>
                {pending && <p role="status">Processing papers…</p>}
                {!instructor && !exam.resultsReleased && <p>Results will appear after the instructor releases them.</p>}
                {instructor && copies.some((c) => c.copy.status === "needs_review") && (
                  <p>
                    {copies.filter((c) => c.copy.status === "needs_review").length} papers need your review. Open a paper to check the scan and
                    confirm each flagged step.
                  </p>
                )}
                {copies.map(({ copy, total, maxTotal, rubricVersion }) => (
                  <div className="row line" key={copy.id}>
                    <button
                      className="quiet"
                      onClick={() =>
                        run(async () => {
                          setDetail(await call("getCopy", { copyId: copy.id }));
                          requestAnimationFrame(() => document.getElementById("paper")?.focus());
                        })
                      }
                    >
                      {copy.label} ·{" "}
                      {!instructor && !exam.resultsReleased && ["marked", "needs_review"].includes(copy.status)
                        ? "submitted"
                        : copy.status.replaceAll("_", " ")}
                    </button>
                    {total !== undefined && (
                      <span>
                        {total} / {maxTotal}
                        {copy.status !== "marked" ? " provisional" : ""}
                      </span>
                    )}
                    {editable && (copy.status === "failed" || (rubricVersion !== undefined && rubric?.version !== rubricVersion)) && (
                      <button
                        onClick={() =>
                          run(async () => {
                            await call("remarkCopy", { copyId: copy.id });
                            await open(exam);
                          })
                        }
                      >
                        Regrade
                      </button>
                    )}
                  </div>
                ))}
                {editable && copies.length > 0 && copies.every((c) => c.copy.status === "marked" && c.rubricVersion === rubric?.version) && (
                  <button
                    className="mt-5"
                    onClick={() =>
                      run(async () => {
                        if (window.confirm("Release results to students and close submissions?")) {
                          await call("releaseResults", ids);
                          await open(exam);
                        }
                      })
                    }
                  >
                    Release results
                  </button>
                )}
              </section>
            )}
            {detail && (
              <section tabIndex={-1} id="paper" key={detail.copy.id}>
                <span className="eyebrow">
                  {detail.copy.label} · {detail.copy.status.replaceAll("_", " ")}
                </span>
                <h2>{instructor ? "Marking desk" : "My paper"}</h2>
                {detail.pageUrls.map((p) => (
                  <a className="scan" key={p.index} target="_blank" rel="noreferrer" href={p.url}>
                    Open page {p.index + 1}
                  </a>
                ))}
                {detail.copy.status === "failed" && (
                  <p role="alert">{instructor ? detail.copy.failReason : "Your paper needs attention from your instructor."}</p>
                )}
                {detail.transcript && (
                  <details>
                    <summary>Extracted text</summary>
                    <p>{detail.transcript.words.map((w) => w.text).join(" ")}</p>
                  </details>
                )}
                {detail.result && (
                  <>
                    <p className="stamp">
                      {detail.result.total} / {detail.result.maxTotal} ·{" "}
                      {detail.result.flaggedCount ? detail.result.flaggedCount + " steps to review" : "Reviewed"}
                    </p>
                    {detail.analysis && (
                      <div className="notice">
                        <h3>{detail.analysis.topics.some((t) => t.lostMarks > 0) ? "Where to focus" : "Full marks"}</h3>
                        {detail.analysis.topics
                          .filter((t) => t.lostMarks > 0)
                          .map((t) => (
                            <p key={t.topic}>
                              {t.topic} · {t.maxMarks - t.lostMarks} of {t.maxMarks} marks. Review the missed criteria below.
                            </p>
                          ))}
                      </div>
                    )}
                    {detail.result.questions.map((q, i) => {
                      const definition = (detail.analysis?.questions ?? questions).find((x) => x.id === q.questionId);
                      const answer = detail.answers.find((a) => a.questionId === q.questionId);
                      return (
                        <article key={q.questionId}>
                          <div className="line">
                            <h3>
                              Question {definition?.number ?? i + 1} {definition?.topic}
                            </h3>
                            <strong>
                              {q.marks} / {q.maxMarks} {!q.counted && " · Not counted"}
                            </strong>
                          </div>
                          <p>{definition?.text}</p>
                          {answer?.text && <p className="notice">{answer.text}</p>}
                          {q.steps.map((s) => {
                            const step = definition?.steps.find((a) => a.id === s.stepId);
                            const review = s.review;
                            const suggestion = s.generatedBy.promptVersion.startsWith("nli-") && s.generatedBy.modelId !== "review";
                            return (
                              <div className="row" key={s.stepId}>
                                <strong>
                                  {step?.description ?? "Step " + (q.steps.indexOf(s) + 1)} · {finalStepMarks(s)}
                                  {step ? " / " + step.marks : ""} marks
                                </strong>
                                {s.proposal.evidence.type === "quote" && s.check.found && (
                                  <p className="text-ink">“{s.proposal.evidence.text}”</p>
                                )}
                                {instructor && suggestion && (
                                  <p className="eyebrow">
                                    {s.proposal.marks > 0
                                      ? "AI suggestion · " + s.proposal.marks + " marks"
                                      : "AI could not confirm this criterion"}
                                  </p>
                                )}
                                {review ? <p>Instructor · {review.note || "Reviewed"}</p> : <p>{s.proposal.reason}</p>}
                                {!instructor && step && q.counted && review && !review.note && finalStepMarks(s) < step.marks && (
                                  <p>Practise explaining this point in your own words. Check your answer against the criterion above.</p>
                                )}
                                {instructor && !review && s.flags.length > 0 && !suggestion && (
                                  <p className="text-redpen">Needs review · {s.flags.join(", ").replaceAll("_", " ")}</p>
                                )}
                                {editable && step && rubric?.version === detail.result?.rubricVersion && (
                                  <form
                                    onSubmit={submit(async (d) => {
                                      const copyId = detail.copy.id;
                                      await call(
                                        "reviewStep",
                                        { copyId, stepId: s.stepId },
                                        Number(d.get("marks")) === s.marks && suggestion && s.marks > 0
                                          ? { action: "approve", note: value(d, "note") || undefined }
                                          : { action: "override", marks: Number(d.get("marks")), note: value(d, "note") || undefined },
                                      );
                                      await open(exam);
                                      setDetail(await call("getCopy", { copyId }));
                                    })}
                                  >
                                    <label>
                                      Marks out of {step.marks}
                                      <input
                                        type="number"
                                        min="0"
                                        max={step.marks}
                                        step=".5"
                                        name="marks"
                                        defaultValue={
                                          !review && (s.generatedBy.modelId === "review" || (suggestion && !s.proposal.marks))
                                            ? ""
                                            : finalStepMarks(s)
                                        }
                                        required
                                      />
                                    </label>
                                    <label>
                                      Feedback
                                      <input name="note" defaultValue={review?.note ?? ""} maxLength={1000} />
                                    </label>
                                    <button>Confirm mark</button>
                                  </form>
                                )}
                              </div>
                            );
                          })}
                          {!instructor && q.feedback && !q.steps.some((s) => s.proposal.reason === q.feedback) && <p>{q.feedback}</p>}
                        </article>
                      );
                    })}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </fieldset>
    </main>
  );
}
