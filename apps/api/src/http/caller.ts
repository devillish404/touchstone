import { Role } from "@touchstone/shared";
import type { Identity } from "./router";

/** Cognito groups arrive as "[teacher]" or "[teacher student]" through the HTTP API's JWT authorizer. */
export function groupsOf(claim: unknown): string[] {
  if (Array.isArray(claim)) return claim.map(String);
  if (typeof claim !== "string") return [];
  return claim.replace(/^\[|\]$/g, "").split(/[\s,]+/).filter(Boolean);
}

/**
 * The signed-in person, from the ID token's claims. No sub or email → null (401).
 * No role group yet → an identity without a role: it may only call POST /me/role.
 */
export function callerOf(claims: Record<string, unknown>): Identity | null {
  const role = groupsOf(claims["cognito:groups"]).map((g) => Role.safeParse(g)).find((r) => r.success)?.data;
  const id = typeof claims.sub === "string" ? claims.sub : undefined;
  const email = typeof claims.email === "string" ? claims.email : undefined;
  if (!id || !email) return null;
  return { id, email, ...(role ? { role } : {}), ...(typeof claims.name === "string" ? { name: claims.name } : {}) };
}
