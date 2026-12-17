import assert from "node:assert/strict";
import { test } from "node:test";
import { S3Files } from "./files";

test("upload links carry no checksum the browser can't match", async () => {
  // Production settings, with fake credentials: presigning is local, nothing is sent.
  const files = new S3Files("bucket", { region: "ap-south-1", credentials: { accessKeyId: "AKIAEXAMPLE", secretAccessKey: "x" } });
  const url = new URL(await files.uploadLink("uploads/e/copy/x.pdf", "application/pdf", 1234));
  assert.deepEqual([...url.searchParams.keys()].filter((k) => /checksum/i.test(k)), []);
  assert.match(url.searchParams.get("X-Amz-SignedHeaders") ?? "", /content-length/);
});
