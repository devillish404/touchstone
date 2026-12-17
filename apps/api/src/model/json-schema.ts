import { z } from "zod";

/**
 * Turns a Zod schema into the JSON Schema a model is asked to follow.
 *
 * Claude's structured outputs accept only part of JSON Schema: no numeric or
 * length limits, no oneOf, and every object closed. `strictJsonSchema` removes
 * what isn't allowed and writes it into the field's description instead, so
 * the model still sees the rule. Zod checks the full rules on the reply anyway.
 * https://platform.claude.com/docs/en/build-with-claude/structured-outputs#json-schema-limitations
 */

type Json = Record<string, unknown>;

/** The schema as Zod writes it (for models that take full JSON Schema in a tool). */
export function fullJsonSchema(schema: z.ZodType): Json {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Json;
  return json;
}

const SUPPORTED_FORMATS = new Set(["date-time", "time", "date", "duration", "email", "hostname", "uri", "ipv4", "ipv6", "uuid"]);

/** Limits that are only there because Zod's z.int() adds them. Not worth telling the model about. */
const isSafeIntBound = (v: unknown) => v === Number.MAX_SAFE_INTEGER || v === Number.MIN_SAFE_INTEGER;

export function strictJsonSchema(schema: z.ZodType): Json {
  return strictify(fullJsonSchema(schema));
}

function strictify(node: unknown): Json {
  if (typeof node !== "object" || node === null || Array.isArray(node)) return node as Json;
  const src = node as Json;
  const out: Json = {};
  const notes: string[] = [];

  for (const [key, value] of Object.entries(src)) {
    switch (key) {
      case "minimum":
        if (!isSafeIntBound(value)) notes.push(`at least ${value}`);
        break;
      case "maximum":
        if (!isSafeIntBound(value)) notes.push(`at most ${value}`);
        break;
      case "exclusiveMinimum":
        notes.push(`more than ${value}`);
        break;
      case "exclusiveMaximum":
        notes.push(`less than ${value}`);
        break;
      case "multipleOf":
        notes.push(`a multiple of ${value}`);
        break;
      case "minLength":
        if (value !== 0 && value !== 1) notes.push(`at least ${value} characters`);
        break;
      case "maxLength":
        notes.push(`at most ${value} characters`);
        break;
      case "minItems":
        if (value === 0 || value === 1) out.minItems = value;
        else notes.push(`at least ${value} items`);
        break;
      case "maxItems":
        notes.push(`at most ${value} items`);
        break;
      case "format":
        if (typeof value === "string" && SUPPORTED_FORMATS.has(value)) out.format = value;
        break;
      case "oneOf":
        out.anyOf = (value as unknown[]).map(strictify);
        break;
      case "anyOf":
      case "allOf":
        out[key] = (value as unknown[]).map(strictify);
        break;
      case "properties":
        out.properties = Object.fromEntries(Object.entries(value as Json).map(([k, v]) => [k, strictify(v)]));
        break;
      case "items":
        out.items = strictify(value);
        break;
      case "$defs":
      case "definitions":
        out[key] = Object.fromEntries(Object.entries(value as Json).map(([k, v]) => [k, strictify(v)]));
        break;
      default:
        out[key] = value;
    }
  }

  if (out.type === "object" || out.properties !== undefined) out.additionalProperties = false;
  if (notes.length > 0) {
    const rule = `Must be ${notes.join(", ")}.`;
    out.description = typeof out.description === "string" ? `${out.description} ${rule}` : rule;
  }
  return out;
}
