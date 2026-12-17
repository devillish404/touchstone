import { Alert, AlertDescription, AlertTitle } from "@touchstone/ui/components/alert";
import { Badge } from "@touchstone/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@touchstone/ui/components/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@touchstone/ui/components/empty";
import { Hourglass } from "lucide-react";
import type { Metadata } from "next";

import { formatMarks } from "@/components/marks";
import { ExamBadges, PageHeader, PageShell } from "@/components/page";
import { data } from "@/lib/data";

export const metadata: Metadata = { title: "Your scripts" };

export default async function StudentHome() {
  const me = await data.me("student");
  const mine = await data.myCopies(me);
  const rows = await Promise.all(mine.map(async (summary) => ({ summary, exam: await data.getExam(summary.copy.examId) })));

  return (
    <PageShell>
      <PageHeader
        eyebrow={<Badge variant="outline">Student · {me.displayName}</Badge>}
        title="Your scripts"
        description="Join an exam with the code your teacher gives you, upload your answer script as a PDF, and see where every mark went once results are out."
      />

      {rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>No scripts yet</EmptyTitle>
            <EmptyDescription>Ask your teacher for the join code.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map(({ summary, exam }) =>
            exam ? (
              <li key={summary.copy.id}>
                <Card className="h-full">
                  <CardHeader>
                    <div className="flex flex-wrap gap-1.5">
                      <ExamBadges exam={exam} />
                    </div>
                    <CardTitle className="text-lg">{exam.title}</CardTitle>
                    <CardDescription>Uploaded as {summary.copy.label}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {exam.resultsReleased && summary.total !== undefined ? (
                      <p className="cn-font-heading text-3xl font-semibold tabular-nums">
                        {formatMarks(summary.total)}
                        <span className="text-lg text-muted-foreground"> / {formatMarks(summary.maxTotal)}</span>
                      </p>
                    ) : (
                      <Alert>
                        <Hourglass aria-hidden="true" />
                        <AlertTitle>Results not released yet</AlertTitle>
                        <AlertDescription>Your teacher is checking the marks. You&apos;ll see every step here once they release them.</AlertDescription>
                      </Alert>
                    )}
                  </CardContent>
                </Card>
              </li>
            ) : null,
          )}
        </ul>
      )}
    </PageShell>
  );
}
