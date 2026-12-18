import { Tokenizer } from "@huggingface/tokenizers";
import type { z } from "zod";
import type { ModelProposal, Step } from "@touchstone/shared";
import type { Files } from "../data/files";
import { checkReply, ModelReplyError, type ModelGateway, type ModelReply, type ModelRequest } from "./gateway";
import { modelKey, repository, revision, verified, type Artifact } from "./weights";
import { reserve } from "./allowance";

type Scores = { support: number; contradiction: number };
type Classify = (answer: string, claim: string) => Promise<Scores | undefined>;

// The model predicts entailment, neutrality or contradiction for one pair of texts.
// It never sees other students' work. Download once per warm marking container.
async function loadModel(files: Pick<Files, "get">): Promise<Classify> {
  const ort = await import("onnxruntime-node");
  const load = async (name: Artifact) => verified(name, await files.get(modelKey(name)));
  const json = async (name: Artifact) => JSON.parse(new TextDecoder().decode(await load(name)));
  const tokenizer = new Tokenizer(await json("tokenizer.json"), await json("tokenizer_config.json"));
  const session = await ort.InferenceSession.create(await load("onnx/model_quantized.onnx"), {
    executionProviders: ["cpu"],
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
  });
  return async (answer, claim) => {
    const { ids, attention_mask } = tokenizer.encode(answer, { text_pair: claim });
    // Never truncate away a correction or negation.
    if (ids.length > 512) return;
    const tensor = (v: number[]) => new ort.Tensor("int64", BigInt64Array.from(v, BigInt), [1, v.length]);
    const result = await session.run({ input_ids: tensor(ids), attention_mask: tensor(attention_mask) });
    const logits = Array.from(result.logits!.data as Float32Array);
    if (logits.length !== 3 || !logits.every(Number.isFinite)) throw new Error("Invalid model output");
    const probs = logits.map((v) => Math.exp(v - Math.max(...logits)));
    const sum = probs.reduce((a, b) => a + b, 0);
    return { support: probs[0]! / sum, contradiction: probs[2]! / sum };
  };
}

function uncertain(step: Step, reason: string): ModelProposal {
  return { stepId: step.id, marks: 0, verdict: "none", confidence: "low", evidence: { type: "none" }, mistake: null, reason };
}
function conflicts(answer: string, claim: string) {
  const negative = /\b(no|never|not|without|neither|cannot|none)\b|n['’]t\b/i;
  if (negative.test(answer) !== negative.test(claim)) return true;
  const numbers = claim.match(/[-+]?\d+(?:\.\d+)?/g) ?? [];
  const given: string[] = answer.match(/[-+]?\d+(?:\.\d+)?/g) ?? [];
  if (numbers.some((n) => !given.includes(n))) return true;
  const opposite = [
    [/\b(double[sd]?|doubling|twice)\b/i, /\b(halv\w*|half|unchanged|constant current|same|triples?)\b/i],
    [/\b(increase\w*|rise[sd]?|rising)\b/i, /\b(decrease\w*|falls?|falling|unchanged)\b/i],
  ] as const;
  return opposite.some(([a, b]) => (a.test(claim) && b.test(answer)) || (b.test(claim) && a.test(answer)));
}

export async function assessStep(step: Step, answer: string, classify: Classify): Promise<ModelProposal> {
  if (
    ["diagram", "formula", "substitution", "working", "unit"].includes(step.kind) ||
    !answer ||
    answer.length > 1800 ||
    /[\u0900-\u0dff\u0600-\u06ff]/u.test(answer + step.description)
  ) {
    return uncertain(step, "Check the scan. This criterion needs instructor assessment.");
  }
  let contradiction = false;
  for (const claim of [step.description, ...step.acceptable.slice(0, 2)]) {
    if (!claim.trim() || claim.length > 500) continue;
    const scores = await classify(answer, claim);
    if (!scores) continue;
    if (scores.contradiction >= 0.92) contradiction = true;
    if (scores.support < 0.93 || conflicts(answer, claim)) continue;
    // For answers with multiple sentences, narrow the evidence only if it still supports the claim.
    let quote = answer;
    const sentences = answer.split(/(?<=[.!?])\s+/);
    if (sentences.length > 1 && sentences.length <= 5) {
      for (const sentence of sentences) {
        if (!conflicts(sentence, claim) && ((await classify(sentence, claim))?.support ?? 0) >= 0.93) {
          quote = sentence;
          break;
        }
      }
    }
    return {
      stepId: step.id,
      marks: step.marks,
      verdict: "full",
      confidence: "medium",
      mistake: null,
      evidence: { type: "quote", text: quote },
      reason: "The quoted answer supports this criterion.",
    };
  }
  const proposal = uncertain(
    step,
    contradiction
      ? "The answer appears to contradict the expected point. Compare it with the criterion."
      : "The model could not verify this point. Check for an alternative explanation or partial credit.",
  );
  if (contradiction) proposal.evidence = { type: "quote", text: answer };
  return proposal;
}

export class EntailmentGateway implements ModelGateway {
  private loaded?: Promise<Classify>;
  constructor(private files: Pick<Files, "get">) {}
  async run<S extends z.ZodType>(request: ModelRequest<S>): Promise<ModelReply<z.infer<S>>> {
    if (request.task !== "mark" || !request.assessment) throw new Error("Local inference requires a marking request");
    const { question, words } = request.assessment;
    const answer = words.map((w) => w.text).join(" ");
    let proposals: ModelProposal[] = [];
    let modelId = repository;
    try {
      // Each question consumes one reservation with a bounded number of sentence comparisons.
      await reserve("inference");
      const classify = await (this.loaded ??= loadModel(this.files));
      let remaining = 32;
      const bounded: Classify = (a, c) => (remaining-- > 0 ? classify(a, c) : Promise.resolve(undefined));
      for (const step of question.steps) {
        proposals.push(
          words.some((w) => w.confidence < 0.8) || question.kind === "mcq" || question.kind === "numerical"
            ? uncertain(step, "Check the original scan and the expected answer.")
            : await assessStep(step, answer, bounded),
        );
      }
    } catch (error) {
      this.loaded = undefined;
      console.warn(JSON.stringify({ event: "inference_unavailable", kind: error instanceof Error ? error.name : "unknown" }));
      modelId = "review";
      proposals = question.steps.map((step) => uncertain(step, "AI grading was unavailable. Please review the scan."));
    }
    const checked = checkReply(request, { proposals });
    if (!checked.ok) throw new ModelReplyError("Invalid assessment", "mark", checked.problems);
    return {
      data: checked.data,
      generatedBy: { modelId, promptVersion: "nli-v1-" + revision.slice(0, 10), at: new Date().toISOString() },
      attempts: 1,
    };
  }
}
