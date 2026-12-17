import { rubricMaxMarks } from "@touchstone/shared";
import { Badge } from "@touchstone/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@touchstone/ui/components/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@touchstone/ui/components/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@touchstone/ui/components/table";
import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { formatMarks } from "@/components/marks";
import { CopyStatusBadge, ExamBadges, PageHeader, PageShell } from "@/components/page";
import { data } from "@/lib/data";

export async function generateMetadata(props: PageProps<"/teacher/exams/[examId]">): Promise<Metadata> {
  const { examId } = await props.params;
  const exam = await data.getExam(examId);
  return { title: exam?.title ?? "Exam" };
}

export default async function ExamPage(props: PageProps<"/teacher/exams/[examId]">) {
  const { examId } = await props.params;
  const exam = await data.getExam(examId);
  if (!exam) notFound();
  const [rubric, copies] = await Promise.all([data.getRubric(exam.id), data.listCopies(exam.id)]);

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/teacher", label: "Your exams" }}
        eyebrow={<ExamBadges exam={exam} />}
        title={exam.title}
        description={`${exam.maxMarks} marks. Students join with the code below and upload their own script as a PDF.`}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardDescription>Join code for the class</CardDescription>
              <CardTitle className="font-mono text-3xl tracking-[0.25em]">{exam.joinCode}</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground">
              Results are {exam.resultsReleased ? "released to students." : "hidden from students until you release them."}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardDescription className="flex items-center gap-1.5">
                {rubric?.status === "locked" ? <Lock aria-hidden="true" className="size-3" /> : null}
                {rubric ? (rubric.status === "locked" ? `Rubric locked · version ${rubric.version}` : "Rubric draft") : "No rubric yet"}
              </CardDescription>
              <CardTitle className="text-base">
                {rubric ? `${rubric.questions.length} questions · ${formatMarks(rubricMaxMarks(rubric))} marks` : "Add a rubric to start marking"}
              </CardTitle>
            </CardHeader>
            {rubric ? (
              <CardContent>
                <ul className="flex flex-col divide-y">
                  {rubric.questions.map((q) => (
                    <li key={q.id} className="flex items-baseline justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="font-mono text-xs text-muted-foreground">Q{q.number}</span>{" "}
                        <span className="text-sm">{q.topic}</span>
                        {q.choiceGroup ? (
                          <Badge variant="outline" className="ml-1.5 align-middle">
                            OR
                          </Badge>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {q.steps.length} {q.steps.length === 1 ? "step" : "steps"} · {formatMarks(q.maxMarks)} {q.maxMarks === 1 ? "mark" : "marks"}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            ) : null}
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Copies</CardTitle>
            <CardDescription>Each copy is one student&apos;s script, known only by its label. Names never reach the AI.</CardDescription>
          </CardHeader>
          <CardContent>
            {copies.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>No copies yet</EmptyTitle>
                  <EmptyDescription>Copies appear here as students upload their scripts.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Copy</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Marks</TableHead>
                    <TableHead className="text-right">Waiting for you</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {copies.map(({ copy, total, maxTotal, flaggedCount }) => (
                    <TableRow key={copy.id}>
                      <TableCell className="font-medium">{copy.label}</TableCell>
                      <TableCell>
                        <CopyStatusBadge status={copy.status} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMarks(total)} / {formatMarks(maxTotal)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{flaggedCount ?? "–"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
