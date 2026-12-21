import { randomUUID } from "node:crypto";
import { Material, type Course, type CoursePresentation } from "@touchstone/shared";
import { ItemExistsError } from "../data/table";
import { checkSources, courseSources, selectSources } from "../pipeline/presentation";
import type { ApiDeps } from "./handlers";
import { HttpError, notFound, type Caller, type Handlers } from "./router";

export function presentationHandlers(deps: ApiDeps, courseFor: (caller: Caller, id: string) => Promise<Course>): Handlers {
  const { store, files } = deps;
  const now = () => deps.now().toISOString();
  const invalid = (message: string) => new HttpError("validation_failed", message);
  async function read(caller: Caller, params: Record<string, string>) {
    const course = await courseFor(caller, params.courseId!);
    const deck = await store.presentation(course.id, params.presentationId!);
    if (!deck) throw notFound("Presentation");
    // A hard Lambda timeout cannot write a failure. Recover abandoned jobs without racing a completed save.
    if (
      (deck.status === "queued" || deck.status === "generating") &&
      deps.now().getTime() - Date.parse(deck.updatedAt) > 17 * 60_000
    ) {
      const failed: CoursePresentation = {
        ...deck,
        status: "failed",
        revision: deck.revision + 1,
        updatedAt: now(),
        error: "Generation timed out. Try fewer slides or shorter materials.",
      };
      try {
        await store.putPresentation(failed);
        return failed;
      } catch (e) {
        if (!(e instanceof ItemExistsError)) throw e;
        return (await store.presentation(course.id, deck.id)) ?? deck;
      }
    }
    return deck;
  }
  return {
    async presentationDesk({ caller, params }) {
      const { id } = await courseFor(caller, params.courseId!);
      const [sources, decks] = await Promise.all([courseSources(store, id), store.presentations(id)]);
      return { materials: sources.map((m) => Material.parse(m)), decks };
    },
    async materialUpload({ caller, params, body }) {
      const { id } = await courseFor(caller, params.courseId!);
      const key = "materials/" + id + "/" + randomUUID() + ".pdf";
      const uploadUrl = await files.uploadLink(key, "application/pdf", body.sizeBytes);
      return { key, uploadUrl, expiresAt: new Date(deps.now().getTime() + 900000).toISOString() };
    },
    async addMaterial({ caller, params, body }) {
      const course = await courseFor(caller, params.courseId!);
      if (body.kind === "pdf") {
        const prefix = "materials/" + course.id + "/";
        if (!body.key.startsWith(prefix) || !/^[a-f0-9-]{36}\.pdf$/.test(body.key.slice(prefix.length)))
          throw invalid("Upload a PDF for this course.");
        const file = await files.head(body.key);
        if (!file || file.contentType !== "application/pdf" || !file.sizeBytes || file.sizeBytes > 10 * 1024 * 1024)
          throw invalid("Choose a PDF up to 10 MB.");
      }
      const id = randomUUID();
      await store.addMaterial(course.id, id, body);
      return { id, title: body.title, kind: body.kind };
    },
    async createPresentation({ caller, params, body }) {
      const course = await courseFor(caller, params.courseId!);
      const sources = selectSources(await courseSources(store, course.id), body);
      if (!sources) throw invalid("Check the selected materials and their @ references.");
      const deck: CoursePresentation = {
        id: randomUUID(),
        title: body.prompt.slice(0, 90),
        courseId: course.id,
        brief: body,
        updatedAt: now(),
        revision: 1,
        status: "queued",
      };
      await store.putPresentation(deck);
      try {
        await deps.startPresentation({ courseId: course.id, presentationId: deck.id });
      } catch {
        await store.putPresentation({ ...deck, status: "failed", revision: 2, error: "Generation could not start." });
        throw new HttpError("pipeline_failed", "Generation could not start. Please retry.");
      }
      return deck;
    },
    async getPresentation({ caller, params }) {
      return read(caller, params);
    },
    async editPresentation({ caller, params, body }) {
      const deck = await read(caller, params);
      const conflict = () => invalid("This presentation has changed. Reopen it before saving.");
      if (deck.status !== "ready" || deck.revision !== body.revision) throw conflict();
      try {
        checkSources(body.lecture, deck.brief);
      } catch {
        throw invalid("Choose a source for each slide.");
      }
      const updated = {
        ...deck,
        title: body.lecture.title,
        lecture: body.lecture,
        brief: { ...deck.brief, theme: body.theme },
        revision: deck.revision + 1,
        updatedAt: now(),
      };
      try {
        await store.putPresentation(updated);
      } catch (e) {
        if (e instanceof ItemExistsError) throw conflict();
        throw e;
      }
      return updated;
    },
  };
}
