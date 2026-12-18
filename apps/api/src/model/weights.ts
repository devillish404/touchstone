import { createHash } from "node:crypto";

export const revision = "72a1ce83a0144efaf828b3c3844320a61197a53d";
export const repository = "Xenova/DeBERTa-v3-base-mnli-fever-anli";
export const artifacts = {
  "onnx/model_quantized.onnx": "ab9da76bb06054ea6b921560c1ecf5683a9e4d96f0ea73d78d3b4a8990aea882",
  "tokenizer.json": "a86f883318afa11c8c10466f1bf4efaeb6ded28a52cbe57217a8fa0d0a2a87df",
  "tokenizer_config.json": "d8d3bb123b99317634d5ee3d1d2d8b2ddb01510a0654687fc2639a5347a7291f",
} as const;
export type Artifact = keyof typeof artifacts;
export const modelKey = (file: Artifact) => "models/" + revision + "/" + file;

export function verified(file: Artifact, bytes: Uint8Array) {
  if (createHash("sha256").update(bytes).digest("hex") !== artifacts[file]) throw new Error("Unexpected model checksum for " + file);
  return bytes;
}
