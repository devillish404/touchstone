import { fetchAuthSession } from "aws-amplify/auth/server";
import { NextResponse, type NextRequest } from "next/server";

import { homeFor, roleFromClaims } from "@/lib/auth/role";
import { runWithAmplifyServerContext } from "@/lib/auth/server";
import { isLive } from "@/lib/config";

/**
 * Live mode only: before a desk page renders, refresh the Cognito session
 * (new tokens land in the response cookies) and send people where they belong:
 * signed out → sign-in, no role yet → choose-role, the other role's desk → their own.
 * The API checks all of this again on every call; this only saves a wasted page.
 */
export async function proxy(request: NextRequest) {
  if (!isLive) return NextResponse.next();

  const response = NextResponse.next();
  const session = await runWithAmplifyServerContext({
    nextServerContext: { request, response },
    operation: async (ctx) => {
      try {
        const idToken = (await fetchAuthSession(ctx)).tokens?.idToken;
        return idToken ? { role: roleFromClaims(idToken.payload) } : null;
      } catch {
        return null;
      }
    },
  });

  const path = request.nextUrl.pathname;
  const go = (to: string) => NextResponse.redirect(new URL(to, request.url));

  if (!session) return path === "/choose-role" ? go("/sign-in") : go(`/sign-in?next=${encodeURIComponent(path)}`);
  if (!session.role) return path === "/choose-role" ? response : go("/choose-role");
  const home = homeFor(session.role);
  if (path === "/choose-role" || !path.startsWith(home)) return go(home);
  return response;
}

export const config = {
  matcher: ["/instructor/:path*", "/student/:path*", "/choose-role"],
};
