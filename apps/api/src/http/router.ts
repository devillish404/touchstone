import { z } from "zod";
import { endpoints, type ApiError, type EndpointName, type ErrorCode, type Role } from "@touchstone/shared";

/**
 * Routes a request to its handler using the contract's endpoint list, and
 * enforces the contract on the way in and out:
 *   - the caller's role must be in the endpoint's `who`
 *   - the body must match the endpoint's request schema
 *   - the handler's answer must match the response schema (a bug here is a 500, never a bad reply)
 */

export interface Caller {
  id: string; // Cognito sub
  role: Role;
  email: string;
  name?: string;
}

/** Someone signed in, who may not have picked a role yet. */
export type Identity = Omit<Caller, "role"> & { role?: Role };

export interface HttpRequest {
  method: string;
  path: string;
  body?: string | null;
  caller: Identity | null; // null when not signed in (no usable token)
}

export interface HttpResponse {
  status: number;
  body: unknown;
}

const STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  role_not_chosen: 403,
  role_already_set: 409,
  forbidden: 403,
  not_found: 404,
  validation_failed: 400,
  rubric_not_locked: 409,
  rubric_locked: 409,
  rubric_total_mismatch: 409,
  results_not_released: 403,
  invalid_join_code: 404,
  upload_too_large: 413,
  pipeline_failed: 500,
  internal: 500,
};

/** Thrown by handlers to answer with a contract error. */
export class HttpError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly issues?: { path: string; message: string }[],
    cause?: unknown,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "HttpError";
  }
}

export const notFound = (what: string) => new HttpError("not_found", `${what} not found`);
export const forbidden = (message = "You can't open this") => new HttpError("forbidden", message);

type Request<N extends EndpointName> = (typeof endpoints)[N]["request"] extends z.ZodType ? z.infer<(typeof endpoints)[N]["request"]> : null;
type Response<N extends EndpointName> = z.input<(typeof endpoints)[N]["response"]>;

/** Routes with an empty "who" (any login) get an Identity whose role may be missing; every other route gets a Caller with a role. */
type CallerOf<N extends EndpointName> = (typeof endpoints)[N]["who"] extends readonly [] ? Identity : Caller;

export type Handler<N extends EndpointName> = (ctx: { caller: CallerOf<N>; params: Record<string, string>; body: Request<N> }) => Promise<Response<N>>;
export type Handlers = { [N in EndpointName]?: Handler<N> };

interface Route {
  name: EndpointName;
  method: string;
  pattern: RegExp;
  paramNames: string[];
}

const routes: Route[] = (Object.keys(endpoints) as EndpointName[]).map((name) => {
  const { method, path } = endpoints[name];
  const paramNames: string[] = [];
  const pattern = new RegExp(
    "^" + path.replace(/\{(\w+)\}/g, (_m, p: string) => (paramNames.push(p), "([^/]+)")) + "$",
  );
  return { name, method, pattern, paramNames };
});
// Fixed paths win over parameters ("/courses/join" before "/courses/{courseId}").
routes.sort((a, b) => a.paramNames.length - b.paramNames.length);

function errorBody(code: ErrorCode, message: string, issues?: { path: string; message: string }[]): ApiError {
  return { error: { code, message, ...(issues ? { issues } : {}) } };
}

const fail = (code: ErrorCode, message: string, issues?: { path: string; message: string }[]): HttpResponse => ({
  status: STATUS[code],
  body: errorBody(code, message, issues),
});

export async function route(handlers: Handlers, req: HttpRequest, log: (msg: string, extra?: object) => void = () => {}): Promise<HttpResponse> {
  const path = req.path.replace(/\/+$/, "") || "/";
  const matches = routes.map((r) => ({ r, m: r.pattern.exec(path) })).filter((x) => x.m !== null);
  if (matches.length === 0) return fail("not_found", `No route for ${path}`);
  const hit = matches.find((x) => x.r.method === req.method);
  if (!hit) return fail("not_found", `${req.method} is not allowed on ${path}`);
  const { r, m } = hit;
  const endpoint = endpoints[r.name];

  if (!req.caller) return fail("unauthorized", "Sign in first");
  const who = endpoint.who as readonly string[];
  if (who.length > 0) {
    if (!req.caller.role) return fail("role_not_chosen", "Choose whether you're an instructor or a student first");
    if (!who.includes(req.caller.role)) return fail("forbidden", `Only ${endpoint.who.join(" or ")} accounts can do this`);
  }

  let body: unknown = null;
  if (endpoint.request) {
    let raw: unknown;
    try {
      raw = req.body ? JSON.parse(req.body) : undefined;
    } catch {
      return fail("validation_failed", "The body is not valid JSON");
    }
    const parsed = endpoint.request.safeParse(raw);
    if (!parsed.success) {
      return fail(
        "validation_failed",
        "The request doesn't match the contract",
        parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      );
    }
    body = parsed.data;
  }

  const handler = handlers[r.name] as Handler<EndpointName> | undefined;
  if (!handler) return fail("internal", `${r.name} is not built yet`);
  const params = Object.fromEntries(r.paramNames.map((p, i) => [p, decodeURIComponent(m![i + 1]!)]));

  try {
    const out = await handler({ caller: req.caller as Caller, params, body: body as never });
    const checked = endpoint.response.safeParse(out);
    if (!checked.success) {
      log("response failed the contract", { endpoint: r.name, issues: checked.error.issues.slice(0, 5) });
      return fail("internal", "The server built a reply that doesn't match the contract");
    }
    return { status: 200, body: checked.data };
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.cause !== undefined) log("handler failed", { endpoint: r.name, error: String(e.cause) });
      return fail(e.code, e.message, e.issues);
    }
    log("handler failed", { endpoint: r.name, error: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    return fail("internal", "Something went wrong on our side");
  }
}
