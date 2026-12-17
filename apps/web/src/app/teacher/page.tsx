import { Badge } from "@touchstone/ui/components/badge";
import { buttonVariants } from "@touchstone/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@touchstone/ui/components/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@touchstone/ui/components/empty";
import { ArrowRight } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { ExamBadges, PageHeader, PageShell } from "@/components/page";
import { data } from "@/lib/data";

export const metadata: Metadata = { title: "Your exams" };

export default async function TeacherHome() {
  const me = await data.me("teacher");
  const exams = await data.listExams(me);
  const rows = await Promise.all(
    exams.map(async (exam) => {
      const [rubric, copies] = await Promise.all([data.getRubric(exam.id), data.listCopies(exam.id)]);
      return { exam, rubric, copies };
    }),
  );

  return (
    <PageShell>
      <PageHeader
        eyebrow={<Badge variant="outline">Teacher · {me.displayName}</Badge>}
        title="Your exams"
        description="Each exam has a locked rubric and the class's answer scripts. Open one to see its copies and the marks waiting for you."
      />

      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No exams yet</EmptyTitle>
            <EmptyDescription>Create an exam to get a join code for your class.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map(({ exam, rubric, copies }) => {
            const waiting = copies.filter((c) => c.copy.status === "needs_review").length;
            const marked = copies.filter((c) => c.copy.status === "marked" || c.copy.status === "needs_review").length;
            return (
              <li key={exam.id}>
                <Card className="h-full">
                  <CardHeader>
                    <div className="flex flex-wrap gap-1.5">
                      <ExamBadges exam={exam} />
                    </div>
                    <CardTitle className="text-lg">{exam.title}</CardTitle>
                    <CardDescription>
                      {exam.maxMarks} marks ·{" "}
                      {rubric ? (rubric.status === "locked" ? `Rubric locked (version ${rubric.version})` : "Rubric still a draft") : "No rubric yet"}
                    </CardDescription>
                    <CardAction>
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Join code</span>
                        <span className="font-mono text-base font-semibold tracking-[0.2em]">{exam.joinCode}</span>
                      </div>
                    </CardAction>
                  </CardHeader>
                  <CardContent>
                    <dl className="grid grid-cols-3 gap-3">
                      <Stat label="Copies" value={copies.length} />
                      <Stat label="Marked" value={marked} />
                      <Stat label="Need your check" value={waiting} highlight={waiting > 0} />
                    </dl>
                  </CardContent>
                  <CardFooter className="border-t py-3">
                    <Link href={`/teacher/exams/${exam.id}` as Route} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                      Open exam
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </CardFooter>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </PageShell>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 border-l-2 border-border pl-3 data-[highlight=true]:border-gold" data-highlight={highlight}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="cn-font-heading text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
