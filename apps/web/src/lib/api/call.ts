import { ApiError, endpoints, type EndpointName, type ErrorCode } from "@touchstone/shared";
import type { z } from "zod";

import { API_URL } from "@/lib/config";

/**
 * One call to the HTTP API, by its name in the contract (packages/shared/src/api.ts).
 * Works on the server and in the browser: the caller brings the Cognito ID token.
 * Every reply is checked against the contract's response schema before anyone uses it.
 */

type Ep<N extends EndpointName> = (typeof endpoints)[N];
export type ApiRequest<N extends EndpointName> = Ep<N>["request"] extends z.ZodType ? z.input<Ep<N>["request"]> : never;
export type ApiResponse<N extends EndpointName> = z.output<Ep<N>["response"]>;

/** The API said no, or couldn't be reached. `code` is the contract's error code. */
export class ApiCallError extends Error {
  override name = "ApiCallError";
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "network",
    message: string,
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

export type CallOptions<N extends EndpointName> = {
  params?: Record<string, string>;
  body?: ApiRequest<N>;
};

export async function callApi<N extends EndpointName>(name: N, token: string | undefined, options: CallOptions<N> = {}): Promise<ApiResponse<N>> {
  const endpoint = endpoints[name];
  if (!API_URL) throw new ApiCallError(0, "network", "NEXT_PUBLIC_API_URL is not set");
  const path = endpoint.path.replace(/\{(\w+)\}/g, (_m, p: string) => {
    const value = options.params?.[p];
    if (!value) throw new Error(`${name}: missing the ${p} parameter`);
    return encodeURIComponent(value);
  });

  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: endpoint.method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(options.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiCallError(0, "network", "Couldn't reach Touchstone. Check your connection and try again.");
  }

  const json: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const err = ApiError.safeParse(json);
    if (err.success) throw new ApiCallError(res.status, err.data.error.code, err.data.error.message, err.data.error.issues);
    throw new ApiCallError(res.status, res.status === 401 ? "unauthorized" : "internal", `The server answered ${res.status}`);
  }
  const parsed = endpoint.response.safeParse(json);
  if (!parsed.success) throw new ApiCallError(500, "internal", `The server's reply to ${name} doesn't match the contract`);
  return parsed.data as ApiResponse<N>;
}
