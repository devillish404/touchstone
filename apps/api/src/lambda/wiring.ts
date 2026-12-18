import { S3Files } from "../data/files";
import { Store } from "../data/store";
import { DynamoTable } from "../data/table";
import { createBedrockGateway, createGateway } from "../model";
import { BedrockReader, type Reader } from "../pipeline/reader";

/** Real AWS clients for the Lambda handlers, made once per container. */

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

let cached: { store: Store; files: S3Files } | undefined;
export function storage() {
  cached ??= { store: new Store(new DynamoTable(required("TABLE_NAME"))), files: new S3Files(required("BUCKET_NAME")) };
  return cached;
}

export const gateway = () => createGateway(process.env);

export function reader(): Reader {
  return new BedrockReader(createBedrockGateway(process.env));
}

/** One JSON log line, the format CloudWatch is set to. */
export function log(message: string, extra: object = {}) {
  console.log(JSON.stringify({ level: "info", message, ...extra }));
}

/** Everything a pipeline step needs. */
export const deps = () => ({ ...storage(), gateway: gateway(), reader: reader(), now: () => new Date() });
