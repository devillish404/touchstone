import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { randomUUID } from "node:crypto";
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";

// Operator-only setup for synthetic pilot logins. Creates a fresh identity on every run.
// Read passwords directly from a local terminal. Never pass them in flags, files or logs.
async function createPilotUser() {
  const role = process.argv[2] ?? "teacher";
  if (role !== "teacher" && role !== "student") throw new Error("Choose teacher or student.");
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Use an interactive terminal.");
  const region = "ap-southeast-2";
  const profile = process.env.AWS_PROFILE || "touchstone";
  const pool = execFileSync(
    "aws",
    [
      "cloudformation",
      "describe-stacks",
      "--stack-name",
      "touchstone-pilot",
      "--query",
      "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue | [0]",
      "--output",
      "text",
      "--profile",
      profile,
      "--region",
      region,
      "--no-cli-pager",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
  if (!pool.startsWith(region + "_")) throw new Error("The Sydney pilot is unavailable.");
  const terminal = createInterface({ input: process.stdin, terminal: true, historySize: 0 });
  terminal.on("SIGINT", () => terminal.close());
  const prompt = async (message: string) => {
    process.stdout.write(message);
    const value = await terminal.question("");
    process.stdout.write("\n");
    return value;
  };
  let password: string;
  try {
    password = await prompt("Choose a classroom password with at least 12 characters, a lowercase letter and a digit. Input is hidden. ");
    if (password.length < 12 || password.length > 128 || !/[a-z]/.test(password) || !/[0-9]/.test(password) || /\s/.test(password)) {
      throw new Error("Use 12 to 128 characters including a lowercase letter and a digit. Omit spaces.");
    }
    if (password !== (await prompt("Repeat the classroom password. "))) throw new Error("Passwords differ.");
  } finally {
    terminal.close();
  }
  const client = new CognitoIdentityProviderClient({ region, profile });
  const username = role + "-" + randomUUID().slice(0, 8) + "@pilot.invalid";
  const user = { UserPoolId: pool, Username: username };
  await client.send(new AdminCreateUserCommand({ ...user, MessageAction: "SUPPRESS", UserAttributes: [{ Name: "email", Value: username }] }));
  await client.send(new AdminAddUserToGroupCommand({ ...user, GroupName: role }));
  await client.send(new AdminSetUserPasswordCommand({ ...user, Permanent: true, Password: password }));
  console.log("Your " + role + " login is " + username);
  console.log("Use this address and your classroom password at /live.");
}
createPilotUser().catch((error: unknown) => {
  // AWS error details can include identifiers. Only show local validation errors.
  console.error(
    error instanceof Error && error.name === "Error" && !("cmd" in error)
      ? error.message
      : "Could not create a user. Check your AWS profile and the pilot stack.",
  );
  process.exitCode = 1;
});
