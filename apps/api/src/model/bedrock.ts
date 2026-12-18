import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
  type ConverseCommandInput,
  type ConverseCommandOutput,
  type Message,
} from "@aws-sdk/client-bedrock-runtime";
import type { z } from "zod";
import {
  ModelReplyError,
  checkReply,
  type ContentPart,
  type ModelGateway,
  type ModelReply,
  type ModelRequest,
  type ModelTask,
} from "./gateway";
import { reserve } from "./allowance";
import { fullJsonSchema, strictJsonSchema } from "./json-schema";

/**
 * The gateway on Amazon Bedrock (Converse API).
 *
 * How the model is made to answer in JSON depends on the model:
 * - Claude: structured outputs (outputConfig.textFormat). Current Claude models
 *   reject forced tool choice and sampling settings such as temperature.
 * - Others (e.g. Amazon Nova): a forced call to one tool whose input is the reply.
 * Either way the reply is parsed with Zod: the schema sent is a request, not a guarantee.
 */
export type ReplyMode = "json_schema" | "tool";

/** Claude ids look like "anthropic.claude-…" or "global.anthropic.claude-…" (inference profiles). */
export const replyModeFor = (modelId: string): ReplyMode => (/(^|\.)anthropic\./.test(modelId) ? "json_schema" : "tool");

const REPLY_TOOL = "submit";

/** Cost guard on every call. A dense handwritten page is the longest reply we ask for. */
const MAX_REPLY_TOKENS = 8192;

export class BedrockGateway implements ModelGateway {
  constructor(
    private readonly client: Pick<BedrockRuntimeClient, "send">,
    /** The Bedrock model (or inference profile) id for each task. */
    private readonly modelFor: (task: ModelTask) => string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async run<S extends z.ZodType>(request: ModelRequest<S>): Promise<ModelReply<z.infer<S>>> {
    const modelId = this.modelFor(request.task);
    const mode = replyModeFor(modelId);
    const messages: Message[] = [{ role: "user", content: request.content.map(toBlock) }];
    const usage = { inputTokens: 0, outputTokens: 0 };
    let problems: string[] = [];

    for (let attempt = 1; attempt <= 2; attempt++) {
      if(request.content.filter(c=>c.type==="image").length>8 || request.content.reduce((n,c)=>n+(c.type==="text"?c.text.length:0),0)>24000)
        throw new Error("Input exceeds the pilot limit of 8 images or 24000 characters.");
      await reserve(request.task === "transcribe" ? "reading" : "inference");
      const out = (await this.client.send(new ConverseCommand(buildInput(request, modelId, mode, messages)))) as ConverseCommandOutput;
      usage.inputTokens += out.usage?.inputTokens ?? 0;
      usage.outputTokens += out.usage?.outputTokens ?? 0;

      const reply = out.output?.message;
      const got = reply ? readReply(reply, mode) : undefined;
      if (got === undefined) {
        problems = [`No ${mode === "tool" ? `call to the ${REPLY_TOOL} tool` : "JSON answer"} (stop reason: ${out.stopReason ?? "unknown"})`];
      } else {
        const checked = got.ok ? checkReply(request, got.value) : { ok: false as const, problems: [got.problem] };
        if (checked.ok) {
          return {
            data: checked.data,
            generatedBy: { modelId, promptVersion: request.promptVersion, at: this.now().toISOString() },
            usage,
            attempts: attempt,
          };
        }
        problems = checked.problems;
      }

      // A cut-off or refused reply would fail the same way again.
      if (!reply || out.stopReason === "max_tokens" || out.stopReason === "guardrail_intervened" || out.stopReason === "content_filtered") break;

      // Send the problems back and ask once more.
      const feedback = `Your answer was rejected:\n- ${problems.join("\n- ")}\nAnswer again, correcting these problems.`;
      const toolUseId = reply.content?.find((b) => b.toolUse)?.toolUse?.toolUseId;
      messages.push(reply, {
        role: "user",
        content: toolUseId
          ? [{ toolResult: { toolUseId, status: "error", content: [{ text: feedback }] } }]
          : [{ text: feedback }],
      });
    }
    throw new ModelReplyError(`The ${request.task} reply failed its checks`, request.task, problems);
  }
}

function buildInput<S extends z.ZodType>(
  request: ModelRequest<S>,
  modelId: string,
  mode: ReplyMode,
  messages: Message[],
): ConverseCommandInput {
  const base: ConverseCommandInput = {
    modelId,
    system: [{ text: request.system }],
    messages,
    inferenceConfig: { maxTokens: Math.min(request.maxTokens ?? 4096, MAX_REPLY_TOKENS) },
  };
  if (mode === "json_schema") {
    return {
      ...base,
      outputConfig: {
        textFormat: {
          type: "json_schema",
          structure: { jsonSchema: { name: request.task, schema: JSON.stringify(strictJsonSchema(request.schema)) } },
        },
      },
    };
  }
  return {
    ...base,
    toolConfig: {
      tools: [
        {
          toolSpec: {
            name: REPLY_TOOL,
            description: "Submit your answer. Always answer by calling this tool, exactly once.",
            inputSchema: { json: fullJsonSchema(request.schema) as never },
          },
        },
      ],
      toolChoice: { tool: { name: REPLY_TOOL } },
    },
  };
}

/** The JSON the model answered with, or why it couldn't be read. Undefined if there's no answer at all. */
function readReply(reply: Message, mode: ReplyMode): { ok: true; value: unknown } | { ok: false; problem: string } | undefined {
  if (mode === "tool") {
    const toolUse = reply.content?.find((b) => b.toolUse?.name === REPLY_TOOL)?.toolUse;
    return toolUse ? { ok: true, value: toolUse.input } : undefined;
  }
  const text = (reply.content ?? []).flatMap((b) => (b.text !== undefined ? [b.text] : [])).join("").trim();
  if (text === "") return undefined;
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, problem: "The answer was not valid JSON" };
  }
}

function toBlock(part: ContentPart): ContentBlock {
  return part.type === "text"
    ? { text: part.text }
    : { image: { format: part.format, source: { bytes: part.bytes } } };
}
