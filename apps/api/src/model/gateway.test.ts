import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { ConverseCommand, ConverseCommandOutput } from "@aws-sdk/client-bedrock-runtime";
import { ModelMarking, ModelRubricDraft, ModelSplit } from "@touchstone/shared";
import { BedrockGateway, FixtureGateway, FixtureMissingError, ModelReplyError, createGateway, replyModeFor } from ".";
import { fixtureLookup } from "./demo-fixtures";
import { strictJsonSchema } from "./json-schema";

const proposal = {
  stepId: "q2-s1",
  verdict: "full",
  marks: 1,
  evidence: { type: "quote", text: "V = IR" },
  confidence: "high",
  mistake: null,
  reason: "Writes Ohm's law.",
};

const request = {
  task: "mark" as const,
  promptVersion: "mark-v1",
  system: "You mark answers.",
  content: [{ type: "text" as const, text: "Mark this." }],
  schema: ModelMarking,
  fixtureKey: "copy-07/q2",
};

/** A fake Bedrock client that replies with the given outputs in turn and records what it was sent. */
function fakeClient(replies: Array<Partial<ConverseCommandOutput>>) {
  const sent: ConverseCommand["input"][] = [];
  return {
    sent,
    client: {
      send: async (cmd: ConverseCommand) => {
        sent.push(structuredClone(cmd.input));
        const next = replies.shift();
        if (!next) throw new Error("no more fake replies");
        return next;
      },
    } as never,
  };
}

const textReply = (text: string, stopReason = "end_turn"): Partial<ConverseCommandOutput> => ({
  output: { message: { role: "assistant", content: [{ text }] } },
  stopReason: stopReason as never,
  usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 },
});

const at = () => new Date("2026-12-18T09:00:00Z");

describe("strictJsonSchema", () => {
  test("drops limits Claude's structured outputs reject, and keeps them as words", () => {
    const s = JSON.stringify(strictJsonSchema(ModelMarking));
    for (const banned of ['"minimum"', '"maximum"', '"multipleOf"', '"minLength"', '"maxLength"', '"maxItems"', '"oneOf"']) {
      assert.ok(!s.includes(banned), `${banned} should be gone`);
    }
    assert.ok(s.includes("multiple of 0.5"));
    assert.ok(s.includes('"additionalProperties":false'));
  });

  test("every object is closed, in every schema the model answers", () => {
    for (const schema of [ModelMarking, ModelRubricDraft, ModelSplit]) {
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (typeof n !== "object" || n === null) return;
        const o = n as Record<string, unknown>;
        if (o.type === "object") assert.equal(o.additionalProperties, false);
        Object.values(o).forEach(walk);
      };
      walk(strictJsonSchema(schema));
    }
  });
});

describe("replyModeFor", () => {
  test("Claude uses structured outputs, others a forced tool", () => {
    assert.equal(replyModeFor("in.anthropic.claude-sonnet-5"), "json_schema");
    assert.equal(replyModeFor("anthropic.claude-haiku-4-5-20251001-v1:0"), "json_schema");
    assert.equal(replyModeFor("apac.amazon.nova-pro-v1:0"), "tool");
  });
});

describe("BedrockGateway", () => {
  test("Claude: sends a JSON schema, no temperature, no forced tool; returns the checked reply", async () => {
    const { client, sent } = fakeClient([textReply(JSON.stringify({ proposals: [proposal] }))]);
    const gw = new BedrockGateway(client, () => "in.anthropic.claude-sonnet-5", at);
    const reply = await gw.run(request);
    assert.deepEqual(reply.data, { proposals: [proposal] });
    assert.deepEqual(reply.generatedBy, { modelId: "in.anthropic.claude-sonnet-5", promptVersion: "mark-v1", at: "2026-12-18T09:00:00.000Z" });
    assert.equal(reply.attempts, 1);
    const input = sent[0]!;
    assert.equal(input.outputConfig?.textFormat?.type, "json_schema");
    assert.equal(input.toolConfig, undefined);
    assert.equal(input.inferenceConfig?.temperature, undefined);
  });

  test("a reply that fails the checks is sent back once, then accepted when fixed", async () => {
    const bad = { proposals: [{ ...proposal, marks: 0.3 }] }; // not a half-mark step
    const { client, sent } = fakeClient([textReply(JSON.stringify(bad)), textReply(JSON.stringify({ proposals: [proposal] }))]);
    const reply = await new BedrockGateway(client, () => "in.anthropic.claude-sonnet-5", at).run(request);
    assert.equal(reply.attempts, 2);
    assert.deepEqual(reply.usage, { inputTokens: 200, outputTokens: 40 });
    const retry = sent[1]!.messages!;
    assert.equal(retry.length, 3);
    assert.match(retry[2]!.content![0]!.text!, /rejected[\s\S]*proposals\.0\.marks/);
  });

  test("the extra check (validate) can reject a reply too", async () => {
    const { client } = fakeClient([textReply(JSON.stringify({ proposals: [proposal] })), textReply(JSON.stringify({ proposals: [proposal] }))]);
    const gw = new BedrockGateway(client, () => "in.anthropic.claude-sonnet-5", at);
    await assert.rejects(
      gw.run({ ...request, validate: () => { throw new Error("No proposal for step q2-s2"); } }),
      (e) => e instanceof ModelReplyError && e.problems[0] === "No proposal for step q2-s2",
    );
  });

  test("two bad replies: ModelReplyError, nothing used", async () => {
    const { client } = fakeClient([textReply("not json"), textReply("{}")]);
    await assert.rejects(new BedrockGateway(client, () => "in.anthropic.claude-sonnet-5", at).run(request), ModelReplyError);
  });

  test("a reply cut off at max_tokens isn't retried", async () => {
    const { client, sent } = fakeClient([textReply('{"proposals": [', "max_tokens")]);
    await assert.rejects(new BedrockGateway(client, () => "in.anthropic.claude-sonnet-5", at).run(request), ModelReplyError);
    assert.equal(sent.length, 1);
  });

  test("Nova: answers through a forced tool call", async () => {
    const { client, sent } = fakeClient([
      {
        output: { message: { role: "assistant", content: [{ toolUse: { toolUseId: "t1", name: "submit", input: { proposals: [proposal] } as never } }] } },
        stopReason: "tool_use",
      },
    ]);
    const reply = await new BedrockGateway(client, () => "apac.amazon.nova-pro-v1:0", at).run(request);
    assert.deepEqual(reply.data, { proposals: [proposal] });
    assert.deepEqual(sent[0]!.toolConfig?.toolChoice, { tool: { name: "submit" } });
    assert.equal(sent[0]!.outputConfig, undefined);
  });
});

describe("fixture mode", () => {
  test("is the default and needs no AWS", async () => {
    const gw = createGateway({}, () => fixtureLookup());
    assert.ok(gw instanceof FixtureGateway);
    const reply = await gw.run(request);
    assert.equal(reply.generatedBy.modelId, "fixture");
    assert.deepEqual(reply.data.proposals.map((p) => p.stepId), ["q2-s1", "q2-s2", "q2-s3"]);
  });

  test("recorded splits come back by question number", async () => {
    const gw = new FixtureGateway(fixtureLookup(), at);
    const reply = await gw.run({ ...request, task: "split", schema: ModelSplit, fixtureKey: "copy-07" });
    assert.deepEqual(reply.data.answers.map((a) => a.questionNumber), ["1", "2", "3(a)", "3(b)"]);
  });

  test("a missing fixture fails loudly", async () => {
    await assert.rejects(new FixtureGateway(fixtureLookup()).run({ ...request, fixtureKey: "copy-07/q99" }), FixtureMissingError);
  });

  test("a rubric drafted in fixture mode (questions numbered by position) still finds the recording", () => {
    const lookup = fixtureLookup();
    // The demo's 3rd question is "q3a" with steps "q3a-s1", "q3a-s2"; a drafted rubric calls it "q3".
    const reply = lookup("mark", "any-new-copy/q3") as { proposals: { stepId: string }[] };
    assert.deepEqual(reply.proposals.map((p) => p.stepId), ["q3-s1", "q3-s2"]);
    assert.ok(lookup("feedback", "any-new-copy/q3"), "feedback found by position too");
    assert.equal(lookup("mark", "any-new-copy/q9"), undefined);
  });

  test("bedrock mode is chosen by MODEL_MODE", () => {
    assert.ok(createGateway({ MODEL_MODE: "bedrock" }, () => fixtureLookup()) instanceof BedrockGateway);
    assert.throws(() => createGateway({ MODEL_MODE: "live" }, () => fixtureLookup()));
  });
});
