import type { z } from "zod";
import { ModelReplyError, checkReply, type ModelGateway, type ModelReply, type ModelRequest, type ModelTask } from "./gateway";

/** No recorded reply for this task and key. */
export class FixtureMissingError extends Error {
  override name = "FixtureMissingError";
}

/** Finds a recorded reply, or undefined. */
export type FixtureLookup = (task: ModelTask, key: string) => unknown;

/**
 * The gateway in fixture mode: recorded replies, no AWS, no cost.
 * Recorded replies go through the same checks as live ones, so a stale fixture fails loudly.
 */
export class FixtureGateway implements ModelGateway {
  constructor(
    private readonly lookup: FixtureLookup,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run<S extends z.ZodType>(request: ModelRequest<S>): Promise<ModelReply<z.infer<S>>> {
    const raw = this.lookup(request.task, request.fixtureKey);
    if (raw === undefined) throw new FixtureMissingError(`No fixture for ${request.task} "${request.fixtureKey}"`);
    const checked = checkReply(request, raw);
    if (!checked.ok) {
      throw new ModelReplyError(`Fixture for ${request.task} "${request.fixtureKey}" fails its checks`, request.task, checked.problems);
    }
    return {
      data: checked.data,
      generatedBy: { modelId: "fixture", promptVersion: request.promptVersion, at: this.now().toISOString() },
      attempts: 1,
    };
  }
}
