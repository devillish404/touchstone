import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand, QueryCommand, type QueryCommandInput } from "@aws-sdk/lib-dynamodb";

/**
 * The single DynamoDB table, reduced to the four things the store needs.
 * Two versions: DynamoDB, and in memory (tests and local runs with no AWS).
 */
export interface Item {
  pk: string;
  sk: string;
  gsi1pk?: string;
  gsi1sk?: string;
  gsi2pk?: string;
  gsi2sk?: string;
  [attr: string]: unknown;
}

export type IndexName = "gsi1" | "gsi2";

/** A put that would overwrite an item that must not be overwritten. */
export class ItemExistsError extends Error {
  override name = "ItemExistsError";
}

export interface Table {
  increment(pk: string, sk: string): Promise<number>;
  get(pk: string, sk: string): Promise<Item | undefined>;
  /** With onlyIfNew, throws ItemExistsError if the key is taken. */
  put(item: Item, options?: { onlyIfNew?: boolean; unlessLocked?: boolean; revision?: number }): Promise<void>;
  /** Items under one partition key, sorted by sort key, optionally by prefix. */
  query(q: { index?: IndexName; pk: string; skPrefix?: string; newestFirst?: boolean; limit?: number }): Promise<Item[]>;
}

export class DynamoTable implements Table {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  async increment(pk: string, sk: string) {
    const out = await this.doc.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { pk, sk },
        UpdateExpression: "ADD #n :one",
        ExpressionAttributeNames: { "#n": "sequence" },
        ExpressionAttributeValues: { ":one": 1 },
        ReturnValues: "UPDATED_NEW",
      }),
    );
    return Number(out.Attributes!.sequence);
  }

  async get(pk: string, sk: string) {
    const out = await this.doc.send(new GetCommand({ TableName: this.tableName, ConsistentRead: true, Key: { pk, sk } }));
    return out.Item as Item | undefined;
  }

  async put(item: Item, options: { onlyIfNew?: boolean; unlessLocked?: boolean; revision?: number } = {}) {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: item,
          ...(options.revision !== undefined ? {
            ConditionExpression: "#d.#r = :revision",
            ExpressionAttributeNames: { "#d": "data", "#r": "revision" },
            ExpressionAttributeValues: { ":revision": options.revision },
          } : {}),
          ...(options.unlessLocked
            ? {
                ConditionExpression: "attribute_not_exists(pk) OR #d.#s <> :locked",
                ExpressionAttributeNames: { "#d": "data", "#s": "status" },
                ExpressionAttributeValues: { ":locked": "locked" },
              }
            : {}),
          ...(options.onlyIfNew ? { ConditionExpression: "attribute_not_exists(pk)" } : {}),
        }),
      );
    } catch (e) {
      if (e instanceof Error && e.name === "ConditionalCheckFailedException") throw new ItemExistsError(`${item.pk} ${item.sk} exists`);
      throw e;
    }
  }

  async query(q: { index?: IndexName; pk: string; skPrefix?: string; newestFirst?: boolean; limit?: number }) {
    const pkName = q.index ? `${q.index}pk` : "pk";
    const skName = q.index ? `${q.index}sk` : "sk";
    const items: Item[] = [];
    let start: Record<string, unknown> | undefined;
    do {
      const input: QueryCommandInput = {
        TableName: this.tableName,
        IndexName: q.index,
        ConsistentRead: !q.index,
        KeyConditionExpression: q.skPrefix ? "#pk = :pk AND begins_with(#sk, :sk)" : "#pk = :pk",
        ExpressionAttributeNames: q.skPrefix ? { "#pk": pkName, "#sk": skName } : { "#pk": pkName },
        ExpressionAttributeValues: q.skPrefix ? { ":pk": q.pk, ":sk": q.skPrefix } : { ":pk": q.pk },
        ScanIndexForward: !q.newestFirst,
        ExclusiveStartKey: start,
        Limit: q.limit,
      };
      const out = await this.doc.send(new QueryCommand(input));
      items.push(...((out.Items ?? []) as Item[]));
      start = out.LastEvaluatedKey;
    } while (start && (q.limit === undefined || items.length < q.limit));
    return q.limit === undefined ? items : items.slice(0, q.limit);
  }
}

/** Same behaviour, in memory. Items are copied in and out, like a real database. */
export class MemoryTable implements Table {
  readonly items = new Map<string, Item>();
  async increment(pk: string, sk: string) {
    const key = pk + "\u0000" + sk;
    const sequence = Number(this.items.get(key)?.sequence ?? 0) + 1;
    this.items.set(key, { pk, sk, sequence });
    return sequence;
  }

  async get(pk: string, sk: string) {
    const item = this.items.get(`${pk}\u0000${sk}`);
    return item ? structuredClone(item) : undefined;
  }

  async put(item: Item, options: { onlyIfNew?: boolean; unlessLocked?: boolean; revision?: number } = {}) {
    const key = `${item.pk}\u0000${item.sk}`;
    if (options.revision !== undefined && (this.items.get(key)?.data as { revision?: number })?.revision !== options.revision)
      throw new ItemExistsError("Revision changed");
    if (options.unlessLocked && (this.items.get(key)?.data as { status?: string })?.status === "locked") throw new ItemExistsError(key);
    if (options.onlyIfNew && this.items.has(key)) throw new ItemExistsError(`${item.pk} ${item.sk} exists`);
    this.items.set(key, structuredClone(item));
  }

  async query(q: { index?: IndexName; pk: string; skPrefix?: string; newestFirst?: boolean; limit?: number }) {
    const pkName = q.index ? `${q.index}pk` : "pk";
    const skName = q.index ? `${q.index}sk` : "sk";
    const hits = [...this.items.values()]
      .filter((i) => i[pkName] === q.pk && typeof i[skName] === "string" && (i[skName] as string).startsWith(q.skPrefix ?? ""))
      .sort((a, b) => ((a[skName] as string) < (b[skName] as string) ? -1 : 1));
    if (q.newestFirst) hits.reverse();
    return structuredClone(q.limit === undefined ? hits : hits.slice(0, q.limit));
  }
}
