import { PresentationJob } from "@touchstone/shared";
import { generatePresentation } from "../pipeline/presentation";
import { createBedrockGateway } from "../model";
import { pdfToPages } from "../pdf/pdf-to-pages";
import { draftRubric } from "../pipeline/draft-rubric";
import { prepare, type CopyRef } from "../pipeline/steps";
import { deps, log, storage } from "./wiring";

/**
 * The two Lambdas that render PDFs. Kept apart because they need pdf.js and
 * the native canvas library next to the bundle (scripts/bundle.ts installs them).
 */

export const prepareHandler = (ref: CopyRef) => prepare(deps(), ref, (pdf) => pdfToPages(pdf, { forReading: true, maxPages: 20 }));

export async function draftRubricHandler(input: { examId: string; version: number } | PresentationJob) {
  if ("presentationId" in input) {
    return generatePresentation(PresentationJob.parse(input), {
      ...storage(), gateway: createBedrockGateway(process.env),
      render: (pdf, maxPages) => pdfToPages(pdf, { maxPages, targetWidth: 1250 }),
    });
  }
  const rubric = await draftRubric(deps(), input, (pdf) => pdfToPages(pdf, { forReading: true, maxPages: 8, targetWidth: 1250 }));
  log("rubric drafted", { examId: input.examId, version: input.version, status: rubric.status });
  return { status: rubric.status };
}
