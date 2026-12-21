import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { SFNClient, StartExecutionCommand } from "@aws-sdk/client-sfn";
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { makeHandlers } from "../http/handlers";
import { callerOf } from "../http/caller";
import { CognitoRoleGroups } from "../http/cognito-roles";
import { route } from "../http/router";
import { log, storage } from "./wiring";

/** API Gateway (HTTP API, Cognito JWT) → the contract router. */

const sfn = new SFNClient({});
const lambda = new LambdaClient({});

const handlers = makeHandlers({
  ...storage(),
  roles: new CognitoRoleGroups(process.env.USER_POOL_ID ?? ""),
  now: () => new Date(),
  startPipeline: async (input) => {
    await sfn.send(
      new StartExecutionCommand({
        stateMachineArn: process.env.STATE_MACHINE_ARN,
        name: `${input.copyId}-v${input.rubricVersion}-${Date.now()}`.slice(0, 80),
        input: JSON.stringify(input),
      }),
    );
  },
  startPresentation: async (input) => {
    await lambda.send(new InvokeCommand({
      FunctionName: process.env.DRAFT_FUNCTION_NAME, InvocationType: "Event", Payload: JSON.stringify(input),
    }));
  },
  startDraft: async (input) => {
    await lambda.send(
      new InvokeCommand({ FunctionName: process.env.DRAFT_FUNCTION_NAME, InvocationType: "Event", Payload: JSON.stringify(input) }),
    );
  },
});

export async function handler(event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> {
  // CORS preflight (its own route, no authorizer). API Gateway adds the CORS headers from the template.
  if (event.requestContext.http.method === "OPTIONS") return { statusCode: 204 };
  const claims = (event.requestContext.authorizer?.jwt?.claims ?? {}) as Record<string, unknown>;
  const body = event.body && event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  const res = await route(
    handlers,
    { method: event.requestContext.http.method, path: event.rawPath, body: body ?? null, caller: callerOf(claims) },
    (message, extra) => log(message, { ...extra, path: event.rawPath }),
  );
  return { statusCode: res.status, headers: { "content-type": "application/json" }, body: JSON.stringify(res.body) };
}
