import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { BedrockGateway } from "./bedrock";
import { FixtureGateway, type FixtureLookup } from "./fixture";
import { ModelTask, type ModelGateway } from "./gateway";

export * from "./gateway";
export { BedrockGateway, replyModeFor } from "./bedrock";
export { FixtureGateway, FixtureMissingError, type FixtureLookup } from "./fixture";

/**
 * Default Bedrock model for every task until the handwriting benchmark picks per task.
 * The stack runs in ap-southeast-2 (Sydney), the only region this AWS account's plan allows; the
 * "au." inference profile keeps requests in Australia. Sonnet 5 is not yet available to this account.
 */
export const DEFAULT_MODEL_ID = "au.anthropic.claude-sonnet-4-6";

/**
 * MODEL_MODE=fixture (default) or bedrock.
 * MODEL_ID sets the model for every task; MODEL_ID_MARK, MODEL_ID_SPLIT… override one task.
 */
export function createGateway(env: NodeJS.ProcessEnv, fixtures: () => FixtureLookup): ModelGateway {
  const mode = env.MODEL_MODE ?? "fixture";
  if (mode === "fixture") return new FixtureGateway(fixtures());
  if (mode !== "bedrock") throw new Error(`MODEL_MODE must be "fixture" or "bedrock", not "${mode}"`);

  const client = new BedrockRuntimeClient({
    region: env.BEDROCK_REGION ?? env.AWS_REGION ?? "ap-southeast-2",
    maxAttempts: 5, // the SDK backs off on throttling
  });
  const modelFor = (task: ModelTask) => env[`MODEL_ID_${task.toUpperCase()}`] ?? env.MODEL_ID ?? DEFAULT_MODEL_ID;
  return new BedrockGateway(client, modelFor);
}
