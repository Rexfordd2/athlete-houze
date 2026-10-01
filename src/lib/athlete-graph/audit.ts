import type { DbExecutor } from "@/db/client";
import {
  athleteGraphAuditEvents,
  type AthleteDataVisibility,
  type GraphAuditAction,
} from "@/db/schema/athlete-graph";

export interface WriteGraphAuditInput {
  athleteId?: string | null;
  actorUserId?: string | null;
  actorLabel?: string | null;
  action: GraphAuditAction;
  entityType: string;
  entityId: string;
  visibilityBefore?: AthleteDataVisibility | null;
  visibilityAfter?: AthleteDataVisibility | null;
  summary?: string | null;
  beforeJson?: Record<string, unknown> | null;
  afterJson?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}

const SENSITIVE_AUDIT_ACTIONS: readonly GraphAuditAction[] = [
  "visibility_change",
  "read_sensitive",
  "archive",
  "create",
  "update",
];

export function isSensitiveGraphAuditAction(
  action: GraphAuditAction,
): boolean {
  return SENSITIVE_AUDIT_ACTIONS.includes(action);
}

/** Redact obvious PII keys before persisting audit payloads. */
export function redactAuditPayload(
  input: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!input) return null;
  const blocked = new Set([
    "phone",
    "email",
    "parentPhone",
    "parentEmail",
    "dob",
    "dateOfBirth",
    "ssn",
    "shareToken",
  ]);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (blocked.has(key)) {
      out[key] = "[redacted]";
      continue;
    }
    out[key] = value;
  }
  return out;
}

export async function writeGraphAuditEvent(
  db: DbExecutor,
  input: WriteGraphAuditInput,
) {
  const [row] = await db
    .insert(athleteGraphAuditEvents)
    .values({
      athleteId: input.athleteId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorLabel: input.actorLabel ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      visibilityBefore: input.visibilityBefore ?? null,
      visibilityAfter: input.visibilityAfter ?? null,
      summary: input.summary ?? null,
      beforeJson: redactAuditPayload(input.beforeJson),
      afterJson: redactAuditPayload(input.afterJson),
      metadata: input.metadata ?? {},
    })
    .returning();
  return row;
}
