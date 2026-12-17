import type { Role } from "@touchstone/shared";
import type { Route } from "next";

/** The role in an ID token: its Cognito group ("teacher" or "student"). Undefined until the person picks one. */
export function roleFromClaims(payload: Record<string, unknown> | undefined): Role | undefined {
  const groups = payload?.["cognito:groups"];
  const list = Array.isArray(groups) ? groups.map(String) : [];
  return list.includes("teacher") ? "teacher" : list.includes("student") ? "student" : undefined;
}

export const homeFor = (role: Role): Route => (role === "teacher" ? "/instructor" : "/student");

/** Only same-site paths inside a desk are followed after sign-in. */
export function safeNext(next: string | null | undefined, role: Role): Route {
  const home = homeFor(role);
  if (!next || !next.startsWith(home) || next.startsWith("//")) return home;
  return next as Route;
}
