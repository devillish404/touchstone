import { S3Files } from "../data/files";
import { Store } from "../data/store";
import { DynamoTable } from "../data/table";
import { createGateway } from "../model";
import { fixtureLookup } from "../model/demo-fixtures";
import { FixtureReader, TextractReader, type Reader } from "../pipeline/reader";
import { loadFixture } from "../fixtures";
import { Transcript } from "@touchstone/shared";

/**
 * Real AWS clients for the Lambda handlers, made once per container.
 * MODEL_MODE=fixture swaps Bedrock and Textract for the demo recording.
 */

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const fixtureMode = (process.env.MODEL_MODE ?? "fixture") === "fixture";

let cached: { store: Store; files: S3Files } | undefined;
export function storage() {
  cached ??= { store: new Store(new DynamoTable(required("TABLE_NAME"))), files: new S3Files(required("BUCKET_NAME")) };
  return cached;
}

export const gateway = () => createGateway(process.env, () => fixtureLookup());

export function reader(): Reader {
  return fixtureMode ? new FixtureReader(loadFixture("demo", "transcript.json", Transcript).words) : new TextractReader();
}

/** One JSON log line, the format CloudWatch is set to. */
export function log(message: string, extra: object = {}) {
  console.log(JSON.stringify({ level: "info", message, ...extra }));
}

/** Everything a pipeline step needs. */
export const deps = () => ({ ...storage(), gateway: gateway(), reader: reader(), now: () => new Date() });
