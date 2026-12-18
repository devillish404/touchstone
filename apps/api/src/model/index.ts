import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { EntailmentGateway } from "./entailment";
import { S3Files } from "../data/files";
import { BedrockGateway } from "./bedrock";
import { FixtureGateway, type FixtureLookup } from "./fixture";
import { ModelTask, type ModelGateway } from "./gateway";

export * from "./gateway";
export { BedrockGateway, replyModeFor } from "./bedrock";
export { FixtureGateway, FixtureMissingError, type FixtureLookup } from "./fixture";

/** Claude through the Australian cross-region inference profile (Sydney). */
export const DEFAULT_MODEL_ID = "au.anthropic.claude-sonnet-4-6";

/**
 * MODEL_MODE=fixture (default) or bedrock.
 * MODEL_ID sets the model for every task; MODEL_ID_MARK, MODEL_ID_SPLIT… override one task.
 */
let cached: EntailmentGateway | undefined;
export function createGateway(env: NodeJS.ProcessEnv, fixtures: () => FixtureLookup): ModelGateway {
  const mode = env.MODEL_MODE ?? "fixture";
  if (mode === "fixture") return new FixtureGateway(fixtures());
  if (mode === "live" && env.JUDGMENT === "nli") {
    if (!env.BUCKET_NAME) throw new Error("A model bucket is required");
    return (cached ??= new EntailmentGateway(new S3Files(env.BUCKET_NAME)));
  }
  if (mode !== "bedrock") throw new Error("Invalid MODEL_MODE or JUDGMENT");

  const client = new BedrockRuntimeClient({
    region: env.BEDROCK_REGION ?? env.AWS_REGION ?? "ap-southeast-2",
    maxAttempts: 1, // Step Functions retries throttles. Each attempt reserves its own allowance.
  });
  const modelFor = (task: ModelTask) => env[`MODEL_ID_${task.toUpperCase()}`] ?? env.MODEL_ID ?? DEFAULT_MODEL_ID;
  return new BedrockGateway(client, modelFor);
}
