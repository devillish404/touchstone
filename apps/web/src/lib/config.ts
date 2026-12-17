import type { ResourcesConfig } from "aws-amplify";

/**
 * Which data the app shows, and how it reaches the backend. All public values
 * (NEXT_PUBLIC_, see .env.schema): nothing here is a secret.
 *
 *   fixture: the synthetic demo in fixtures/demo, no AWS. The default, and the demo backup.
 *   live:    the deployed HTTP API, with Cognito sign-in.
 */
export const DATA_MODE: "fixture" | "live" = process.env.NEXT_PUBLIC_DATA_MODE === "live" ? "live" : "fixture";
export const isLive = DATA_MODE === "live";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

/** Cognito, as the API's template sets it up: email sign-in, emailed codes, 10+ characters with a lowercase letter and a digit. */
export const amplifyConfig: ResourcesConfig = {
  Auth: {
    Cognito: {
      userPoolId: process.env.NEXT_PUBLIC_USER_POOL_ID ?? "",
      userPoolClientId: process.env.NEXT_PUBLIC_USER_POOL_CLIENT_ID ?? "",
      loginWith: { email: true },
      signUpVerificationMethod: "code",
      passwordFormat: { minLength: 10, requireLowercase: true, requireNumbers: true, requireUppercase: false, requireSpecialCharacters: false },
    },
  },
};

export type DemoLogin = { email: string; password: string };

const demoLogin = (email?: string, password?: string): DemoLogin | undefined => (email && password ? { email, password } : undefined);

/** The two shared demo accounts behind the sign-in page's desk buttons (synthetic data only). */
export const DEMO_LOGINS = {
  teacher: demoLogin(process.env.NEXT_PUBLIC_DEMO_INSTRUCTOR_EMAIL, process.env.NEXT_PUBLIC_DEMO_INSTRUCTOR_PASSWORD),
  student: demoLogin(process.env.NEXT_PUBLIC_DEMO_STUDENT_EMAIL, process.env.NEXT_PUBLIC_DEMO_STUDENT_PASSWORD),
} as const;
