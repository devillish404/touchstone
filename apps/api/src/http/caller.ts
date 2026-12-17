import { Role } from "@touchstone/shared";
import type { Caller } from "./router";

/** Cognito groups arrive as "[teacher]" or "[teacher student]" through the HTTP API's JWT authorizer. */
export function groupsOf(claim: unknown): string[] {
  if (Array.isArray(claim)) return claim.map(String);
  if (typeof claim !== "string") return [];
  return claim.replace(/^\[|\]$/g, "").split(/[\s,]+/).filter(Boolean);
}

/** The signed-in person, from the token's claims. No role group → null (the API answers 401). */
export function callerOf(claims: Record<string, unknown>): Caller | null {
  const role = groupsOf(claims["cognito:groups"]).map((g) => Role.safeParse(g)).find((r) => r.success)?.data;
  const id = typeof claims.sub === "string" ? claims.sub : undefined;
  const email = typeof claims.email === "string" ? claims.email : undefined;
  if (!role || !id || !email) return null;
  return { id, role, email, ...(typeof claims.name === "string" ? { name: claims.name } : {}) };
}
