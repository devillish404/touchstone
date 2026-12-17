import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthShell, RuleWithWord } from "@/components/auth/auth-shell";
import { DeskSlip, type Desk } from "@/components/auth/desk-slip";
import { SignInForm } from "@/components/auth/sign-in-form";
import { DEMO_LOGINS, isLive } from "@/lib/config";
import { fixtureSource } from "@/lib/data/fixture-source";

export const metadata: Metadata = { title: "Sign in" };

const INSTRUCTOR_CAN = ["Run a course for each section you teach", "Lock the rubric, review only flagged marks", "Release results when you’re ready"];
const STUDENT_CAN = ["Join your course once with its code", "Upload your answer copy for each exam", "See every mark with its quote"];

/** Fixture mode: the desks show what's in the synthetic demo. */
async function fixtureDesks(): Promise<Desk[]> {
  const data = fixtureSource;
  const [teacher, student] = await Promise.all([data.me("teacher"), data.me("student")]);
  const [teacherCourses, studentCourses, studentExams, studentCopies] = await Promise.all([
    data.listCourses(teacher),
    data.listCourses(student),
    data.listExams(student),
    data.myCopies(student),
  ]);
  const name = (title?: string) => (title ? title.replace(/\s*\(.*\)$/, "") : "None yet");
  const courseName = (c?: { code: string; title: string }) => (c ? `${c.code} ${name(c.title)}` : "None yet");
  const firstCopy = studentCopies[0];
  const copyExam = studentExams.find((e) => e.id === firstCopy?.copy.examId);
  const note = "Shared demo login · no password";

  return [
    {
      href: "/instructor",
      tone: "redpen",
      title: "Instructor",
      heading: "I’m an instructor",
      note,
      can: INSTRUCTOR_CAN,
      facts: [
        { k: "Course", v: courseName(teacherCourses[0]?.course) },
        { k: "Join code", v: teacherCourses[0]?.course.joinCode ?? "—" },
      ],
    },
    {
      href: "/student",
      tone: "ink",
      title: "Student",
      heading: "I’m a student",
      note,
      can: STUDENT_CAN,
      facts: [
        { k: "Course", v: courseName(studentCourses[0]?.course) },
        { k: "Your copy", v: firstCopy ? `${firstCopy.copy.label} · ${name(copyExam?.title)}` : "Not uploaded" },
      ],
    },
  ];
}

/** Live mode: each desk signs in to its shared demo account (only if one is set up). */
function liveDesks(): { desk: Desk; demo: NonNullable<(typeof DEMO_LOGINS)["teacher"]> }[] {
  const note = "Shared demo account · one click";
  const out: { desk: Desk; demo: NonNullable<(typeof DEMO_LOGINS)["teacher"]> }[] = [];
  if (DEMO_LOGINS.teacher) {
    out.push({
      demo: DEMO_LOGINS.teacher,
      desk: { href: "/instructor", tone: "redpen", title: "Instructor", heading: "Try the instructor desk", note, can: INSTRUCTOR_CAN, facts: [] },
    });
  }
  if (DEMO_LOGINS.student) {
    out.push({
      demo: DEMO_LOGINS.student,
      desk: { href: "/student", tone: "ink", title: "Student", heading: "Try the student desk", note, can: STUDENT_CAN, facts: [] },
    });
  }
  return out;
}

export default async function SignInPage() {
  if (!isLive) {
    const desks = await fixtureDesks();
    return (
      <AuthShell
        eyebrow="Demo sign-in"
        title="Whose desk is this?"
        lead="Pick your side of the desk. Both are shared demo logins on a synthetic course, so look around freely."
      >
        <div className="mt-10 grid gap-5">
          {desks.map((desk, i) => (
            <DeskSlip key={desk.title} desk={desk} index={i} />
          ))}
        </div>
        <p className="mt-8 flex items-start gap-2 text-sm text-muted-foreground animate-rise" style={{ animationDelay: "0.7s" }}>
          <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 bg-gold" />
          This copy of Touchstone runs on demo data. Nothing you do here is saved.
        </p>
      </AuthShell>
    );
  }

  const demos = liveDesks();
  return (
    <AuthShell eyebrow="Sign in" title="Whose desk is this?" lead="Sign in to your desk, or look around a shared demo desk first.">
      <div className="mt-10 animate-rise" style={{ animationDelay: "0.24s" }}>
        <Suspense>
          <SignInForm />
        </Suspense>
      </div>

      {demos.length > 0 ? (
        <>
          <div className="mt-12 animate-rise" style={{ animationDelay: "0.3s" }}>
            <RuleWithWord>Or try a demo desk</RuleWithWord>
          </div>
          <div className="mt-6 grid gap-5">
            {demos.map(({ desk, demo }, i) => (
              <DeskSlip key={desk.title} desk={desk} index={i} demo={demo} />
            ))}
          </div>
          <p className="mt-8 flex items-start gap-2 text-sm text-muted-foreground animate-rise" style={{ animationDelay: "0.7s" }}>
            <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 bg-gold" />
            Demo desks are shared with everyone trying Touchstone. Use synthetic copies only, never a real student’s.
          </p>
        </>
      ) : null}
    </AuthShell>
  );
}
