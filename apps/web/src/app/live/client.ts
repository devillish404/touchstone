import { endpoints, type EndpointName, MAX_UPLOAD_BYTES } from "@touchstone/shared";
import type { z } from "zod";

const api = process.env.NEXT_PUBLIC_CLASS_API;
const clientId = process.env.NEXT_PUBLIC_CLASS_CLIENT;
export async function signIn(email: string, password: string) {
  if (!clientId || !api) throw new Error("Classroom access is not configured on this build.");
  const r = await fetch("https://cognito-idp.ap-southeast-2.amazonaws.com/", {
    method: "POST",
    headers: { "Content-Type": "application/x-amz-json-1.1", "X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth" },
    body: JSON.stringify({ ClientId: clientId, AuthFlow: "USER_PASSWORD_AUTH", AuthParameters: { USERNAME: email, PASSWORD: password } }),
  });
  const token: unknown = (await r.json()).AuthenticationResult?.IdToken;
  if (!r.ok || typeof token !== "string") throw new Error("Sign-in failed. Check your classroom email and password.");
  return token;
}
export function connect(token: string) {
  async function call<N extends EndpointName>(
    name: N,
    ids: Record<string, string> = {},
    input?: unknown,
  ): Promise<z.output<(typeof endpoints)[N]["response"]>> {
    const e = endpoints[name];
    const path = e.path.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(ids[k]!));
    const body = e.request?.safeParse(input);
    if (body && !body.success) throw new Error(body.error.issues.map((i) => i.path.join(" ") + " " + i.message).join(". "));
    const res = await fetch(api + path, {
      method: e.method,
      cache: "no-store",
      headers: { authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body.data) : undefined,
    });
    if (res.status === 404 && name === "getRubric") throw new Error("No rubric");
    if (res.status === 401) throw new Error("Your session has expired. Sign in again.");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message ?? "Could not load this record.");
    return e.response.parse(data) as z.output<(typeof endpoints)[N]["response"]>;
  }
  async function upload(examId: string, purpose: "copy" | "question_paper" | "marking_scheme", file: File) {
    if (!file.size || file.size > MAX_UPLOAD_BYTES || file.type !== "application/pdf") throw new Error("Select a PDF of at most 50 MB.");
    const link = await call("createUploadUrl", { examId }, { purpose, fileName: "document.pdf", sizeBytes: file.size, contentType: file.type });
    const res = await fetch(link.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
    if (!res.ok) throw new Error("The PDF upload failed. Please retry.");
    return link.key;
  }
  return { call, upload };
}
