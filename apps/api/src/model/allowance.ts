import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";

// Atomic reservations across all concurrent Lambdas. Fail closed if the counter is unavailable.
// Charge failed attempts too. These are usage limits, not a cap on the AWS bill.
const db = new DynamoDBClient({});
export async function reserve(kind: "inference" | "reading") {
  const table = process.env.TABLE_NAME;
  if (!table && !process.env.AWS_LAMBDA_FUNCTION_NAME) return;
  const limit = kind === "reading" ? 250 : 120;
  try {
    await db.send(
      new UpdateItemCommand({
        TableName: table,
        Key: { pk: { S: "USAGE#" + new Date().toISOString().slice(0, 10) }, sk: { S: kind } },
        UpdateExpression: "ADD #used :one",
        ConditionExpression: "attribute_not_exists(#used) OR #used < :limit",
        ExpressionAttributeNames: { "#used": "used" },
        ExpressionAttributeValues: { ":one": { N: "1" }, ":limit": { N: String(limit) } },
      }),
    );
  } catch (e) {
    if (e instanceof Error && e.name === "ConditionalCheckFailedException")
      throw new Error("Daily " + kind + " allowance reached. Retry after midnight UTC.");
    throw e;
  }
}
