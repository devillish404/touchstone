import type { Metadata } from "next";

import { CourseForm } from "@/components/teacher/course-form";
import { PageHead } from "@/components/teacher/page-head";

export const metadata: Metadata = { title: "New course" };

export default function NewCoursePage() {
  return (
    <main id="main" className="mx-auto max-w-6xl px-5 pt-8 pb-24 sm:px-8 lg:pt-10">
      <PageHead
        back={{ href: "/instructor", label: "Your courses" }}
        eyebrow="Instructor desk"
        title="New course"
        lede="One course for each section you teach this term. Students join it once with its code, and every quiz and exam you add lands there."
      />
      <section aria-label="Course details" className="mt-12 max-w-3xl animate-rise" style={{ animationDelay: "0.2s" }}>
        <div className="margin-rule border border-border bg-card py-8 pr-5 pl-12 shadow-[0_22px_44px_-30px_oklch(0.3_0.05_60/0.55)] [--margin:2.25rem] sm:pr-8 sm:pl-20 sm:[--margin:3.5rem]">
          <CourseForm />
        </div>
      </section>
    </main>
  );
}
