import { z } from "zod";

type JsonSchemaObject = {
  type?: string;
  properties?: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
  items?: unknown;
  anyOf?: unknown[];
  [key: string]: unknown;
};

/**
 * Convert a Zod schema to an OpenAI Structured Outputs–compatible JSON Schema.
 * Strips $schema and forces object additionalProperties:false for strict mode.
 */
export function zodToOpenAiJsonSchema(schema: z.ZodType): JsonSchemaObject {
  const raw = z.toJSONSchema(schema) as JsonSchemaObject;
  return sanitizeForOpenAiStrict(raw);
}

function sanitizeForOpenAiStrict(node: JsonSchemaObject): JsonSchemaObject {
  const next: JsonSchemaObject = { ...node };
  delete next.$schema;
  delete next.$id;
  delete next.default;

  if (next.type === "object" || next.properties) {
    next.additionalProperties = false;
    if (next.properties) {
      const props: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(next.properties)) {
        props[key] = sanitizeForOpenAiStrict(value as JsonSchemaObject);
      }
      next.properties = props;
      next.required = Object.keys(props);
    }
  }

  if (next.items && typeof next.items === "object") {
    next.items = sanitizeForOpenAiStrict(next.items as JsonSchemaObject);
  }

  if (Array.isArray(next.anyOf)) {
    next.anyOf = next.anyOf.map((entry) =>
      sanitizeForOpenAiStrict(entry as JsonSchemaObject),
    );
  }

  return next;
}
