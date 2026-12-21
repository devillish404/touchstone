import { z } from "zod";
import { Id, Timestamp } from "./common";

export const Material = z.object({
  id: Id,
  title: z.string().trim().min(1).max(240),
  kind: z.enum(["notes", "pdf", "questions", "paper", "scheme"]),
});
export type Material = z.infer<typeof Material>;
export const AddMaterial = z.discriminatedUnion("kind", [
  Material.pick({ title: true }).extend({ kind: z.literal("notes"), text: z.string().trim().min(1).max(20000) }),
  Material.pick({ title: true }).extend({ kind: z.literal("pdf"), key: z.string().max(300) }),
]);
export type AddMaterial = z.infer<typeof AddMaterial>;

export const DeckTheme = z.enum(["paper", "stone", "ink", "none"]);
export type DeckTheme = z.infer<typeof DeckTheme>;
export const SlideLayout = z.enum(["title", "points", "steps", "question"]);
const ContentSlide = z.object({
  layout: SlideLayout,
  title: z.string().trim().min(1).max(90),
  points: z.array(z.string().trim().min(1).max(150)).min(1).max(4),
  notes: z.string().max(750),
  source: z.string().min(2).max(5),
});
export const LectureSlide = ContentSlide.extend({
  alignment: z.enum(["left", "center", "right"]).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
});
export type LectureSlide = z.infer<typeof LectureSlide>;
export const Lecture = z.object({
  title: z.string().trim().min(1).max(100),
  slides: z.array(LectureSlide).min(1).max(40),
});
export type Lecture = z.infer<typeof Lecture>;
// Keep the model focused on content. Typography belongs to the editor.
export const ModelLecture = Lecture.extend({ slides: z.array(ContentSlide).min(2).max(12) });

const references = z
  .array(z.object({ tag: z.string().regex(/^M[1-9]\d{0,3}$/), id: Id }))
  .min(1)
  .max(6);
export const PresentationBrief = z.object({
  prompt: z.string().trim().min(1).max(1800),
  theme: DeckTheme,
  materials: references,
  count: z.int().min(2).max(12),
});
export type PresentationBrief = z.infer<typeof PresentationBrief>;

export const PresentationInfo = z.object({
  id: z.uuid(),
  title: Lecture.shape.title,
  status: z.enum(["queued", "generating", "ready", "failed"]),
  updatedAt: Timestamp,
  revision: z.int().positive(),
});
export const CoursePresentation = PresentationInfo.extend({
  courseId: Id,
  brief: PresentationBrief,
  lecture: Lecture.optional(),
  error: z.string().max(300).optional(),
});
export type CoursePresentation = z.infer<typeof CoursePresentation>;
export const PresentationJob = z.object({ courseId: Id, presentationId: z.uuid() });
export type PresentationJob = z.infer<typeof PresentationJob>;
export const EditPresentation = z.object({ revision: z.int().positive(), lecture: Lecture, theme: DeckTheme });
