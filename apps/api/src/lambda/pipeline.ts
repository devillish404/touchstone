import { finish, mark, read, split, type CopyRef } from "../pipeline/steps";
import { deps } from "./wiring";

/** Step Functions tasks that don't touch PDFs. Each only wires AWS clients to a pipeline step. */

export const readHandler = (ref: CopyRef) => read(deps(), ref);
export const splitHandler = (ref: CopyRef) => split(deps(), ref);
export const markHandler = (input: CopyRef & { questionId: string }) => mark(deps(), input);
export const finishHandler = (input: CopyRef & { error?: unknown }) => finish(deps(), input);
