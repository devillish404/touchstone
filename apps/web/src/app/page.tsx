import { buttonVariants } from "@touchstone/ui/components/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@touchstone/ui/components/card";
import { Badge } from "@touchstone/ui/components/badge";
import { Separator } from "@touchstone/ui/components/separator";
import { ArrowRight, BookOpenCheck, Calculator, Eye, GraduationCap, Quote, ScanLine, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { confidenceLabel, flagLabel, formatMarks, mistakeLabel, VerdictBadge } from "@/components/marks";
import { data } from "@/lib/data";

export default async function Home() {
  // A real marked step from the demo copy, shown as a preview of what a mark looks like.
  const demo = await data.getCopy("copy-07");
  const rubric = await data.getRubric("exam-demo");
  const question = rubric?.questions.find((q) => q.id === "q2");
  const step = question?.steps.find((s) => s.id === "q2-s3");
  const mark = demo?.result?.questions.find((q) => q.questionId === "q2")?.steps.find((s) => s.stepId === "q2-s3");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 py-12 sm:px-6 sm:py-16">
      <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-6">
          <Badge variant="gold" className="h-6 px-2.5">
            Pre-board season · Class 10 and 12
          </Badge>
          <h1 className="cn-font-heading text-4xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Every answer, tested against the touchstone.
          </h1>
          <p className="max-w-xl text-base text-muted-foreground text-pretty sm:text-lg">
            Goldsmiths rubbed gold on a black stone to test it. Touchstone does the same for handwritten answer sheets: it marks
            every step against the rubric the teacher locked, quotes the line that earned each mark, and asks the teacher only
            when it isn&apos;t sure.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/teacher" className={buttonVariants({ size: "lg" })}>
              Continue as teacher
              <ArrowRight data-icon="inline-end" />
            </Link>
            <Link href="/student" className={buttonVariants({ size: "lg", variant: "outline" })}>
              Continue as student
            </Link>
          </div>
        </div>

        {step && mark ? (
          <Card className="shadow-[0_1px_0_0_var(--border),0_24px_48px_-24px_color-mix(in_oklch,var(--foreground)_25%,transparent)]">
            <CardHeader>
              <CardDescription>
                Question {question?.number} · {question?.topic}
              </CardDescription>
              <CardTitle className="text-base">{step.description}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <VerdictBadge verdict={mark.proposal.verdict} />
                <span className="cn-font-heading text-2xl font-semibold tabular-nums">
                  {formatMarks(mark.marks)}
                  <span className="text-base text-muted-foreground"> / {formatMarks(step.marks)}</span>
                </span>
              </div>
              {mark.proposal.evidence.type === "quote" ? (
                <blockquote className="flex gap-2 border-l-2 border-gold bg-muted/50 px-3 py-2 font-mono text-sm">
                  <Quote aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  {mark.proposal.evidence.text}
                </blockquote>
              ) : null}
              <p className="text-sm text-muted-foreground">{mark.proposal.reason}</p>
              <div className="flex flex-wrap gap-1.5">
                {mark.proposal.mistake ? <Badge variant="outline">{mistakeLabel[mark.proposal.mistake]}</Badge> : null}
                <Badge variant="outline">{confidenceLabel[mark.proposal.confidence]}</Badge>
                {mark.check.found ? <Badge variant="outline">Quote found in answer</Badge> : null}
                {mark.flags.map((f) => (
                  <Badge key={f} variant="flag">
                    {flagLabel[f]}
                  </Badge>
                ))}
              </div>
            </CardContent>
            <CardFooter className="border-t py-3 text-xs text-muted-foreground">
              From the synthetic demo copy. No evidence, no mark.
            </CardFooter>
          </Card>
        ) : null}
      </section>

      <Separator />

      <section className="flex flex-col gap-8" aria-labelledby="how-heading">
        <div className="flex flex-col gap-2">
          <h2 id="how-heading" className="cn-font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            The model suggests. The rubric and our code decide.
          </h2>
          <p className="max-w-2xl text-muted-foreground">
            AI is good at reading handwriting and judging a step. It should never be the one adding up marks.
          </p>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: BookOpenCheck, title: "Lock the rubric", body: "Every question split into steps worth marks. The teacher edits it, then locks it." },
            { icon: ScanLine, title: "Read the script", body: "The student's PDF becomes pages; the handwriting is read and split by question." },
            { icon: Quote, title: "Mark each step", body: "Full, part or no marks, with a quote from the answer and a confidence level." },
            { icon: Calculator, title: "Check and add up", body: "Code checks every quote is really there, caps marks and adds totals. Doubtful marks go to the teacher." },
          ].map(({ icon: Icon, title, body }, i) => (
            <li key={title}>
              <Card className="h-full">
                <CardHeader>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span className="font-mono text-xs tabular-nums">0{i + 1}</span>
                    <Icon aria-hidden="true" className="size-4" />
                  </div>
                  <CardTitle className="text-base">{title}</CardTitle>
                  <CardDescription className="text-sm">{body}</CardDescription>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Promises">
        {[
          { icon: ShieldCheck, title: "No evidence, no mark", body: "A mark without a quote that really appears in the answer is set to zero." },
          { icon: Eye, title: "Asks only when unsure", body: "Teachers review the flagged marks, not the whole pile." },
          { icon: GraduationCap, title: "Students see why", body: "Each lost mark shows the step, the reason and the student's own line." },
        ].map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex gap-3">
            <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold" />
            <div className="flex flex-col gap-1">
              <h3 className="font-medium">{title}</h3>
              <p className="text-sm text-muted-foreground">{body}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
