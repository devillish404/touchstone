import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { S3Files } from "../src/data/files";
import { artifacts, modelKey, repository, revision, verified, type Artifact } from "../src/model/weights";

const bucket = process.env.BUCKET_NAME;
if (!bucket || process.env.AWS_REGION !== "ap-southeast-2") throw new Error("Set BUCKET_NAME and AWS_REGION for the Sydney deployment.");
const files = new S3Files(bucket);
for (const file of Object.keys(artifacts) as Artifact[]) {
  const key = modelKey(file);
  if (await files.head(key)) {
    verified(file, await files.get(key));
    console.log("Verified", file);
    continue;
  }
  async function download() {
    const res = await fetch("https://huggingface.co/" + repository + "/resolve/" + revision + "/" + file);
    if (!res.ok) throw new Error("Model download failed: HTTP " + res.status);
    return new Uint8Array(await res.arrayBuffer());
  }
  const bytes = process.env.MODEL_DIR ? await readFile(join(process.env.MODEL_DIR, file)) : await download();
  await files.put(key, verified(file, bytes), "application/octet-stream");
  console.log("Staged", file);
}
