import Link from "next/link";

// Placeholder until the exam page is designed (next in the revamp).
export default async function ExamPage({ params }: PageProps<"/instructor/courses/[courseId]/exams/[examId]">) {
  const { courseId, examId } = await params;
  return (
    <main id="main" className="grid min-h-[70svh] place-items-center p-8 text-center">
      <div>
        <p className="font-hand text-2xl text-redpen">The exam page ({examId}) is next in the revamp.</p>
        <Link href={`/instructor/courses/${courseId}`} className="mt-4 inline-block underline underline-offset-4">
          Back to the course
        </Link>
      </div>
    </main>
  );
}
