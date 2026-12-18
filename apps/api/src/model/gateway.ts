import { z } from "zod";
import type { GeneratedBy, Question, Word } from "@touchstone/shared";

/**
 * The model gateway: the ONLY way the API talks to an AI model (AGENTS.md rule 4).
 *
 * Every reply is parsed with a Zod schema from @touchstone/shared, plus an
 * optional extra check (e.g. "one proposal per step"). A reply that fails is
 * sent back to the model once with the problem; if it fails again the call
 * throws ModelReplyError and nothing from it is used.
 *
 * Implementations include local entailment, Bedrock and fixtures (recorded replies,
 * no AWS). Callers never know which one they have.
 */

export const ModelTask = z.enum(["mark", "draft_rubric", "split", "transcribe", "feedback"]);
export type ModelTask = z.infer<typeof ModelTask>;

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image"; format: "png" | "jpeg" | "webp"; bytes: Uint8Array };

export interface ModelRequest<S extends z.ZodType> {
  task: ModelTask;
  assessment?: { question: Question; words: Word[] };
  /** Bumped whenever the prompt changes, and stored with every result (GeneratedBy). */
  promptVersion: string;
  system: string;
  content: ContentPart[];
  /** What the reply must match. */
  schema: S;
  /** Extra checks the schema can't express. Throw an Error with a plain message to reject the reply. */
  validate?: (data: z.infer<S>) => void;
  /** Finds the recorded reply in fixture mode, e.g. "copy-07/q2". */
  fixtureKey: string;
  /** Upper bound on the reply length. */
  maxTokens?: number;
}

export interface ModelReply<T> {
  data: T;
  generatedBy: GeneratedBy;
  usage?: { inputTokens: number; outputTokens: number };
  /** How many replies it took (1, or 2 after a retry). */
  attempts: number;
}

export interface ModelGateway {
  run<S extends z.ZodType>(request: ModelRequest<S>): Promise<ModelReply<z.infer<S>>>;
}

/** The model's reply never passed the checks, even after a retry. */
export class ModelReplyError extends Error {
  override name = "ModelReplyError";
  constructor(
    message: string,
    readonly task: ModelTask,
    readonly problems: string[],
  ) {
    super(message);
  }
}

/** Parses and checks one reply. Returns the data, or a list of plain-language problems to send back. */
export function checkReply<S extends z.ZodType>(
  request: Pick<ModelRequest<S>, "schema" | "validate">,
  raw: unknown,
): { ok: true; data: z.infer<S> } | { ok: false; problems: string[] } {
  const parsed = request.schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.slice(0, 20).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const data = parsed.data as z.infer<S>;
  try {
    request.validate?.(data);
  } catch (e) {
    return { ok: false, problems: [e instanceof Error ? e.message : String(e)] };
  }
  return { ok: true, data };
}
