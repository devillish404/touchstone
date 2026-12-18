/**
 * End-to-end check of a deployed stack, the way the web app uses it:
 * Cognito sign-in (SRP, like the browser), role choice, an instructor's course,
 * exam, question paper, AI-drafted rubric, lock; a student who joins, hands in
 * a synthetic copy and waits for marking; review, release, the student's report;
 * then the server-rendered pages of the web app with the same sign-in cookies.
 *
 *   npm run live:e2e -w api                       # web app checks skipped
 *   WEB_URL=http://localhost:3003 npm run live:e2e -w api
 *
 * Reads the stack's ids from apps/web/.env. Makes two throwaway Cognito users
 * (deleted at the end) with your AWS login. Synthetic data only.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import { endpoints, type EndpointName } from "@touchstone/shared";
import { Amplify } from "aws-amplify";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { fetchAuthSession, signIn, signOut } from "aws-amplify/auth";
import { makeTestPdf } from "../src/pdf/make-test-pdf";

// ---------- settings ----------

const env = Object.fromEntries(
  readFileSync(resolve(import.meta.dirname, "../../web/.env"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const API = env.NEXT_PUBLIC_API_URL!;
const POOL = env.NEXT_PUBLIC_USER_POOL_ID!;
const CLIENT = env.NEXT_PUBLIC_USER_POOL_CLIENT_ID!;
const REGION = POOL.split("_")[0]!;
const WEB = process.env.WEB_URL;

// ---------- reporting ----------

let failures = 0;
const ok = (what: string) => console.log(`  ✔ ${what}`);
function check(cond: unknown, what: string, detail?: unknown) {
  if (cond) return ok(what);
  failures++;
  console.log(`  ✖ ${what}${detail === undefined ? "" : `\n      ${JSON.stringify(detail).slice(0, 400)}`}`);
}
const section = (s: string) => console.log(`\n${s}`);

// ---------- Cognito ----------

Amplify.configure({ Auth: { Cognito: { userPoolId: POOL, userPoolClientId: CLIENT, loginWith: { email: true } } } });
// After configure (which resets it): keep tokens where we can turn them into the browser's cookies.
const store = new Map<string, string>();
cognitoUserPoolsTokenProvider.setKeyValueStorage({
  setItem: async (k, v) => void store.set(k, v),
  getItem: async (k) => store.get(k) ?? null,
  removeItem: async (k) => void store.delete(k),
  clear: async () => store.clear(),
});

const admin = new CognitoIdentityProviderClient({ region: REGION });
const made: string[] = [];

async function makeUser(label: string) {
  const email = `e2e-${label}-${randomBytes(4).toString("hex")}@example.com`;
  const password = `E2e-${randomBytes(9).toString("base64url")}-9a`;
  await admin.send(
    new AdminCreateUserCommand({
      UserPoolId: POOL,
      Username: email,
      MessageAction: "SUPPRESS",
      UserAttributes: [
        { Name: "email", Value: email },
        { Name: "email_verified", Value: "true" },
        { Name: "name", Value: `E2E ${label}` },
      ],
    }),
  );
  made.push(email);
  await admin.send(new AdminSetUserPasswordCommand({ UserPoolId: POOL, Username: email, Password: password, Permanent: true }));
  return { email, password };
}

/** Signs in like the browser and returns the ID token plus the cookies the web app's server reads. */
async function login(user: { email: string; password: string }, refresh = false) {
  if (!refresh) {
    await signOut().catch(() => {});
    store.clear();
    const res = await signIn({ username: user.email, password: user.password });
    if (!res.isSignedIn) throw new Error(`sign-in stopped at ${res.nextStep.signInStep}`);
  }
  const session = await fetchAuthSession({ forceRefresh: refresh });
  const token = session.tokens!.idToken!.toString();
  const cookie = [...store].map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("; ");
  return { token, cookie, groups: (session.tokens!.idToken!.payload["cognito:groups"] as string[] | undefined) ?? [] };
}

// ---------- API ----------

type Res = { status: number; body: any };
async function call(token: string, name: EndpointName, params: Record<string, string> = {}, body?: unknown): Promise<Res> {
  const e = endpoints[name];
  const path = e.path.replace(/\{(\w+)\}/g, (_m, p: string) => encodeURIComponent(params[p]!));
  const res = await fetch(API + path, {
    method: e.method,
    headers: { authorization: `Bearer ${token}`, ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => undefined);
  if (res.ok) {
    const parsed = e.response.safeParse(json);
    if (!parsed.success) check(false, `${name} reply matches the contract`, parsed.error.issues.slice(0, 3));
  }
  return { status: res.status, body: json };
}

async function upload(token: string, examId: string, purpose: string, pdf: Buffer): Promise<string> {
  const link = await call(token, "createUploadUrl", { examId }, { purpose, fileName: `${purpose}.pdf`, contentType: "application/pdf", sizeBytes: pdf.length });
  check(link.status === 200, `upload link for the ${purpose.replace("_", " ")}`, link.body);
  const put = await fetch(link.body.uploadUrl, { method: "PUT", body: new Uint8Array(pdf), headers: { "content-type": "application/pdf" } });
  check(put.ok, `PUT to S3 (${put.status})`);
  return link.body.key;
}

async function waitFor<T>(what: string, load: () => Promise<T>, done: (v: T) => boolean, seconds = 180): Promise<T> {
  const until = Date.now() + seconds * 1000;
  let last = await load();
  while (!done(last) && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 4000));
    last = await load();
  }
  check(done(last), what, last);
  return last;
}

async function page(cookie: string | undefined, path: string, expect: (html: string, res: Response) => boolean, what: string) {
  const res = await fetch(WEB + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  const html = res.status === 200 ? await res.text() : "";
  check(expect(html, res), `${what} (${res.status}${res.headers.get("location") ? ` → ${new URL(res.headers.get("location")!, WEB).pathname}` : ""})`);
}

// ---------- the run ----------

async function main() {
  console.log(`API ${API}\nWeb ${WEB ?? "(skipped: set WEB_URL)"}`);

  section("Sign-up and the one-time role");
  const tUser = await makeUser("instructor");
  const sUser = await makeUser("student");
  let t = await login(tUser);
  check(t.groups.length === 0, "a new account has no role");
  let r = await call(t.token, "listCourses");
  check(r.status === 403 && r.body?.error?.code === "role_not_chosen", "no role yet → role_not_chosen", r.body);
  if (WEB) await page(t.cookie, "/instructor", (_h, res) => res.headers.get("location")?.endsWith("/choose-role") ?? false, "web: role-less desk visit → choose-role");
  r = await call(t.token, "chooseRole", {}, { role: "teacher" });
  check(r.status === 200 && r.body.role === "teacher", "chooses instructor", r.body);
  r = await call(t.token, "chooseRole", {}, { role: "student" });
  check(r.status === 409 && r.body?.error?.code === "role_already_set", "a second role is refused (same email can't be both)", r.body);
  t = await login(tUser, true);
  check(t.groups.includes("teacher") && !t.groups.includes("student"), "refreshed token carries only the teacher group", t.groups);
  r = await call(t.token, "me");
  check(r.status === 200 && r.body.role === "teacher", "GET /me as instructor", r.body);

  section("Instructor: course, exam, paper, rubric");
  const course = (await call(t.token, "createCourse", {}, { code: "E2E101", title: "End-to-End Check", term: "semester_1", academicYear: "2026-27", section: "1" })).body;
  check(course?.joinCode, "course created with a join code", course);
  const exam = (await call(t.token, "createExam", {}, { courseId: course.id, title: "Quiz 1", kind: "quiz", maxMarks: 6 })).body;
  check(exam?.id, "exam created", exam);
  const paper = await makeTestPdf([{ lines: ["Q1. State Ohm's law.", "Q2. 12 V across a resistor drives 3 A. Find R."] }]);
  const paperKey = await upload(t.token, exam.id, "question_paper", paper);
  r = await call(t.token, "updateExam", { examId: exam.id }, { questionPaperKey: paperKey });
  check(r.status === 200 && r.body.questionPaperKey === paperKey, "question paper saved on the exam", r.body);
  r = await call(t.token, "draftRubric", { examId: exam.id });
  check(r.status === 200 && r.body.status === "drafting", "rubric drafting started", r.body);
  const drafted = await waitFor(
    "AI draft arrives",
    async () => (await call(t.token, "getRubric", { examId: exam.id })).body,
    (b) => b?.status === "draft" || b?.status === "failed",
  );
  r = await call(t.token, "saveRubric", { examId: exam.id }, { choiceRule: drafted.choiceRule, questions: drafted.questions });
  check(r.status === 200, "draft saved", r.body);
  r = await call(t.token, "lockRubric", { examId: exam.id });
  check(r.status === 200 && r.body.status === "locked", "rubric locked", r.body);

  section("Student: join, hand in, get marked");
  let s = await login(sUser);
  r = await call(s.token, "chooseRole", {}, { role: "student" });
  check(r.status === 200 && r.body.role === "student", "chooses student", r.body);
  s = await login(sUser, true);
  r = await call(s.token, "joinCourse", {}, { joinCode: "ZZZZZZ" });
  check(r.status === 404 && r.body?.error?.code === "invalid_join_code", "a wrong code is refused", r.body);
  r = await call(s.token, "joinCourse", {}, { joinCode: course.joinCode });
  check(r.status === 200 && r.body.id === course.id, "joins with the code", r.body);
  const unfinished = (await call(t.token, "createExam", {}, { courseId: course.id, title: "Quiz 2", kind: "quiz", maxMarks: 6 })).body;
  r = await call(s.token, "listCourseExams", { courseId: course.id });
  check(r.body?.items?.length === 1 && r.body.items[0].id === exam.id, "sees the exam with a locked rubric, not the unfinished one", r.body);
  r = await call(s.token, "getExam", { examId: unfinished.id });
  check(r.status === 404, "the unfinished exam can't be opened by its id either", r.body);
  r = await call(s.token, "listCopies", { examId: exam.id });
  check(r.status === 403, "a student can't see the class list", r.body);
  const copyPdf = await makeTestPdf([{ lines: ["Q2. V = IR so R = V/I = 12/3", "R = 4"] }]);
  const copyKey = await upload(s.token, exam.id, "copy", copyPdf);
  r = await call(s.token, "createCopy", { examId: exam.id }, { pdfKey: copyKey });
  check(r.status === 200, "copy handed in, pipeline started", r.body);
  const copyId = r.body?.id;
  const marked = await waitFor(
    "the pipeline reads and marks the copy",
    async () => (await call(t.token, "getCopy", { copyId })).body,
    (b) => ["marked", "needs_review", "failed"].includes(b?.copy?.status),
    300,
  );
  check(marked?.copy?.status !== "failed", `copy status: ${marked?.copy?.status}`, marked?.copy?.failReason);
  check(marked?.pageUrls?.length > 0, "page images come back as links", marked?.pageUrls);
  const read: any[] = marked?.transcript?.words ?? [];
  const text = read.map((w) => w.text).join(" ");
  check(text.replace(/\s/g, "").includes("R=V/I=12/3") && text.replace(/\s/g, "").includes("R=4"), `the answer was read: "${text}"`);
  check(read.length > 0 && read.every((w) => w.box), "every word has a place on the page", read.filter((w) => !w.box));
  const earned = (marked?.result?.questions ?? []).flatMap((q: any) => q.steps).filter((st: any) => st.marks > 0);
  check(earned.length > 0 && earned.every((st: any) => st.check.found && st.check.wordIds.length > 0), "every mark given has a quote found in the answer", earned);
  for (const q of marked?.result?.questions ?? [])
    for (const st of q.steps) console.log(`      ${st.stepId}: ${st.marks}, ${st.proposal?.evidence?.text ? `"${st.proposal.evidence.text}"` : "no quote"}${st.flags.length ? `, flags: ${st.flags.join(", ")}` : ""}`);
  r = await call(s.token, "getCopy", { copyId });
  check(r.status === 200 && r.body.result === undefined, "student sees no marks before release", r.body?.result);

  section("Instructor: review, release");
  const steps: any[] = marked?.result?.questions?.flatMap((q: any) => q.steps) ?? [];
  const open = steps.filter((st) => st.flags.length > 0);
  if (open.length > 0) {
    r = await call(t.token, "releaseResults", { examId: exam.id });
    check(r.status === 400, "release is refused while flagged marks wait for review", r.body);
  }
  for (const st of open.length > 0 ? open : steps.slice(0, 1)) {
    r = await call(t.token, "reviewStep", { copyId, stepId: st.stepId }, { action: "approve" });
    check(r.status === 200 && typeof r.body.total === "number", `step ${st.stepId} approved, total recomputed`, r.body);
  }
  r = await call(t.token, "getHeatmap", { examId: exam.id });
  check(r.status === 200, "class heatmap", r.body);
  r = await call(t.token, "releaseResults", { examId: exam.id });
  check(r.status === 200 && r.body.resultsReleased === true, "results released", r.body);
  r = await call(s.token, "getCopy", { copyId });
  check(r.status === 200 && typeof r.body.result?.total === "number", `student sees the marks: ${r.body?.result?.total} / ${r.body?.result?.maxTotal}`, r.body);

  if (WEB) {
    section("Web app pages, server-rendered as each person");
    await page(undefined, "/instructor", (_h, res) => res.headers.get("location")?.includes("/sign-in") ?? false, "signed out → sign-in");
    await page(undefined, "/sign-in", (h) => h.includes("Whose desk is this?"), "sign-in page (the email form renders in the browser)");
    await page(undefined, "/sign-up", (h) => h.includes("Get a desk of your own"), "sign-up page");
    await page(t.cookie, "/instructor", (h) => h.includes("E2E101"), "instructor desk lists the course");
    await page(t.cookie, `/instructor/courses/${course.id}`, (h) => h.includes(course.joinCode), "course page shows the join code");
    await page(t.cookie, `/instructor/courses/${course.id}/exams/${exam.id}`, (h) => h.includes("Quiz 1") && h.includes("Copy 01"), "exam page lists the copy");
    await page(t.cookie, `/instructor/courses/${course.id}/exams/${exam.id}/rubric`, (h) => h.includes("Locked"), "rubric page shows it locked");
    await page(t.cookie, `/instructor/courses/${course.id}/exams/${exam.id}/copies/${copyId}`, (h) => h.includes("Marks, step by step"), "review page");
    await page(t.cookie, `/instructor/courses/${course.id}/exams/${exam.id}/heatmap`, (h) => h.length > 0, "heatmap page");
    await page(t.cookie, "/student", (_h, res) => res.headers.get("location")?.endsWith("/instructor") ?? false, "instructor on the student desk → own desk");
    await page(s.cookie, "/student", (h) => h.includes("E2E101"), "student desk lists the joined course");
    await page(s.cookie, `/student/courses/${course.id}`, (h) => h.includes("Quiz 1"), "student course page");
    await page(s.cookie, `/student/copies/${copyId}`, (h) => h.includes("Your marks"), "student report after release");
    await page(s.cookie, "/choose-role", (_h, res) => res.headers.get("location")?.endsWith("/student") ?? false, "choose-role after choosing → own desk");
  }
}

try {
  await main();
} catch (e) {
  failures++;
  console.error("\n✖ stopped:", e);
} finally {
  await signOut().catch(() => {});
  for (const email of made) await admin.send(new AdminDeleteUserCommand({ UserPoolId: POOL, Username: email })).catch(() => {});
  console.log(`\n${failures === 0 ? "All checks passed." : `${failures} check(s) failed.`} Test users deleted (${made.length}).`);
  process.exitCode = failures === 0 ? 0 : 1;
}
