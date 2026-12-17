import "server-only";

import { createServerRunner } from "@aws-amplify/adapter-nextjs";
import { fetchAuthSession } from "aws-amplify/auth/server";
import { cookies } from "next/headers";

import { amplifyConfig } from "@/lib/config";

/** Amplify on the server: the sign-in lives in cookies, so pages can call the API as the person. */
export const { runWithAmplifyServerContext } = createServerRunner({ config: amplifyConfig });

/** The signed-in person's ID token, for API calls from server components. Undefined when signed out. */
export async function serverIdToken(): Promise<string | undefined> {
  return runWithAmplifyServerContext({
    nextServerContext: { cookies },
    operation: async (ctx) => {
      try {
        return (await fetchAuthSession(ctx)).tokens?.idToken?.toString();
      } catch {
        return undefined;
      }
    },
  });
}
