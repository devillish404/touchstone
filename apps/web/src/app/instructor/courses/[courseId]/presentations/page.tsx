import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PresentationDesk } from "@/components/presentations/desk";
import { data } from "@/lib/data";

export const metadata: Metadata = { title: "Presentations" };

export default async function PresentationsPage({ params }: PageProps<"/instructor/courses/[courseId]/presentations">) {
  const { courseId } = await params;
  const course = await data.getCourse(courseId);
  if (!course) notFound();
  return <PresentationDesk courseId={course.id} code={course.code} courseTitle={course.title} />;
}
