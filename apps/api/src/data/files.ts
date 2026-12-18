import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, type S3ClientConfig } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Transcript } from "@touchstone/shared";

/**
 * The private bucket: uploaded PDFs, page images and transcripts.
 * The browser never gets the bucket, only short-lived links.
 *
 * Keys:
 *   uploads/{examId}/{purpose}/{uuid}.pdf   what the browser uploads
 *   pages/{copyId}/{index}.webp             page images made from a copy
 *   ruled/{copyId}/{index}.webp             the same pages with a ruler beside them, only for the model to read
 *   ruled/{copyId}/{index}.ink              where the ink is on each page (pdf/ink.ts)
 *   transcripts/{copyId}.json               the words read from a copy (too big for DynamoDB)
 */
export const keys = {
  upload: (examId: string, purpose: string, id: string) => `uploads/${examId}/${purpose}/${id}.pdf`,
  page: (copyId: string, index: number) => `pages/${copyId}/${String(index).padStart(3, "0")}.webp`,
  ruledPage: (copyId: string, index: number) => `ruled/${copyId}/${String(index).padStart(3, "0")}.webp`,
  ink: (copyId: string, index: number) => `ruled/${copyId}/${String(index).padStart(3, "0")}.ink`,
  transcript: (copyId: string) => `transcripts/${copyId}.json`,
};

/** How long upload and download links last. */
export const LINK_SECONDS = 15 * 60;

export interface Files {
  get(key: string): Promise<Uint8Array>;
  /** Size and type of an object, or undefined if there is none. */
  head(key: string): Promise<{ sizeBytes: number; contentType?: string } | undefined>;
  put(key: string, body: Uint8Array | string, contentType: string): Promise<void>;
  uploadLink(key: string, contentType: string, sizeBytes: number): Promise<string>;
  downloadLink(key: string): Promise<string>;
}

export async function getTranscript(files: Files, copyId: string) {
  const raw = await files.get(keys.transcript(copyId));
  return Transcript.parse(JSON.parse(new TextDecoder().decode(raw)));
}

export async function putTranscript(files: Files, transcript: Transcript) {
  await files.put(keys.transcript(transcript.copyId), JSON.stringify(Transcript.parse(transcript)), "application/json");
}

export class S3Files implements Files {
  private readonly s3: S3Client;

  constructor(
    private readonly bucket: string,
    config: S3ClientConfig = {},
  ) {
    // WHEN_REQUIRED: otherwise the SDK signs a checksum of an empty body into upload links,
    // and S3 rejects the browser's real file (see files.test.ts).
    this.s3 = new S3Client({ requestChecksumCalculation: "WHEN_REQUIRED", ...config });
  }

  async get(key: string) {
    const out = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!out.Body) throw new Error(`Empty object ${key}`);
    return out.Body.transformToByteArray();
  }

  async head(key: string) {
    try {
      const out = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { sizeBytes: out.ContentLength ?? 0, ...(out.ContentType ? { contentType: out.ContentType } : {}) };
    } catch (e) {
      if (e instanceof Error && (e.name === "NotFound" || e.name === "NoSuchKey")) return undefined;
      throw e;
    }
  }

  async put(key: string, body: Uint8Array | string, contentType: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  /** The browser must send exactly this type and size, so the link can't be used for anything else. */
  uploadLink(key: string, contentType: string, sizeBytes: number) {
    return getSignedUrl(this.s3, new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ContentLength: sizeBytes }), {
      expiresIn: LINK_SECONDS,
    });
  }

  downloadLink(key: string) {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: LINK_SECONDS });
  }
}

/** In memory, for tests and local runs. Links are fake but well-formed. */
export class MemoryFiles implements Files {
  readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();

  async get(key: string) {
    const o = this.objects.get(key);
    if (!o) throw Object.assign(new Error(`No object ${key}`), { name: "NoSuchKey" });
    return o.body;
  }

  async head(key: string) {
    const o = this.objects.get(key);
    return o ? { sizeBytes: o.body.byteLength, contentType: o.contentType } : undefined;
  }

  async put(key: string, body: Uint8Array | string, contentType: string) {
    this.objects.set(key, { body: typeof body === "string" ? new TextEncoder().encode(body) : body, contentType });
  }

  async uploadLink(key: string) {
    return `https://files.local/${encodeURI(key)}?upload`;
  }

  async downloadLink(key: string) {
    return `https://files.local/${encodeURI(key)}`;
  }
}
