import type { EndpointName, Role, UploadPurpose } from "@touchstone/shared";
import { Amplify } from "aws-amplify";
import { fetchAuthSession, signIn, signOut } from "aws-amplify/auth";

import { ApiCallError, callApi, type ApiResponse, type CallOptions } from "@/lib/api/call";
import { amplifyConfig, isLive } from "@/lib/config";

import { roleFromClaims } from "./role";

/**
 * Amplify in the browser. `ssr: true` keeps the sign-in in cookies, so the
 * server renders pages as the same person. Configured once, on first import.
 */
if (isLive && typeof window !== "undefined") Amplify.configure(amplifyConfig, { ssr: true });

/** Calls the API as the signed-in person (forms and buttons). */
export async function api<N extends EndpointName>(name: N, options: CallOptions<N> = {}): Promise<ApiResponse<N>> {
  const session = await fetchAuthSession();
  return callApi(name, session.tokens?.idToken?.toString(), options);
}

/** The role in the current token. `refresh` asks Cognito for a new token first (after choosing a role). */
export async function currentRole(refresh = false): Promise<Role | undefined> {
  const session = await fetchAuthSession({ forceRefresh: refresh });
  return roleFromClaims(session.tokens?.idToken?.payload);
}

/**
 * Signs in, first signing out anyone already signed in on this browser.
 * Returns what Cognito wants next: done, or the email still needs its code.
 */
export async function signInWith(email: string, password: string): Promise<"done" | "confirm_sign_up"> {
  await signOut().catch(() => {});
  const { isSignedIn, nextStep } = await signIn({ username: email, password });
  if (isSignedIn) return "done";
  if (nextStep.signInStep === "CONFIRM_SIGN_UP") return "confirm_sign_up";
  throw new Error("This account needs a sign-in step Touchstone doesn't support yet.");
}

/** Uploads a PDF straight to S3 with a short-lived link from the API. Returns the key to hand back to the API. */
export async function uploadPdf(examId: string, purpose: UploadPurpose, file: File): Promise<string> {
  const link = await api("createUploadUrl", {
    params: { examId },
    body: { purpose, fileName: file.name.slice(0, 200), contentType: "application/pdf", sizeBytes: file.size },
  });
  let res: Response;
  try {
    res = await fetch(link.uploadUrl, { method: "PUT", body: file, headers: { "content-type": "application/pdf" } });
  } catch {
    throw new ApiCallError(0, "network", `Couldn't upload ${file.name}. Check your connection and try again.`);
  }
  if (!res.ok) throw new ApiCallError(res.status, "internal", `The upload of ${file.name} failed (${res.status}). Try again.`);
  return link.key;
}

/** Words for a person, from any error a call can throw. */
export function problemText(e: unknown): string {
  if (e instanceof ApiCallError) {
    if (e.code === "validation_failed" && e.issues?.length) return `${e.message}: ${e.issues.map((i) => `${i.path || "form"} ${i.message}`).join("; ")}`;
    return e.message;
  }
  if (e instanceof Error) {
    switch (e.name) {
      case "NotAuthorizedException":
        return "That email and password don't match.";
      case "UserNotFoundException":
        return "That email and password don't match.";
      case "UsernameExistsException":
        return "An account with this email already exists. Sign in instead.";
      case "CodeMismatchException":
        return "That code isn't right. Check the latest email and try again.";
      case "ExpiredCodeException":
        return "That code has expired. Send a new one.";
      case "LimitExceededException":
      case "TooManyRequestsException":
        return "Too many tries. Wait a minute and try again.";
      case "InvalidPasswordException":
        return "Use at least 10 characters, with a lowercase letter and a number.";
      default:
        return e.message;
    }
  }
  return "Something went wrong. Try again.";
}
