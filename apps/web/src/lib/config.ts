import type { ResourcesConfig } from "aws-amplify";

/**
 * How the app reaches the backend: the deployed HTTP API, with Cognito sign-in.
 * All public values (NEXT_PUBLIC_, see .env.schema): nothing here is a secret.
 */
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
