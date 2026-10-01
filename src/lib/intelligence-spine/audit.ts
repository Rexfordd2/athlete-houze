import type { DbExecutor } from "@/db/client";
import { appReportAuditEvents } from "@/db/schema";

export type AuditOutcome =
  | "accepted"
  | "rejected"
  | "duplicated"
  | "unresolved"
  | "conflict";

export interface AppReportAuditInput {
  outcome: AuditOutcome;
  sourceApp?: string | null;
  eventId?: string | null;
  idempotencyKey?: string | null;
  athleteId?: string | null;
  externalAthleteId?: string | null;
  errorCode?: string | null;
  detail?: string | null;
  requestId?: string | null;
}

/**
 * Never log secrets or full payloads.
 *
 * Best-effort by design: the audit trail is a side channel, so an unreachable
 * database or an unapplied `0020_intelligence_spine` migration must not turn a
 * rejected request into a 500. Failures are reported without payload contents
 * so operators can still detect a broken audit path.
 */
export async function writeAppReportAudit(
  db: DbExecutor,
  input: AppReportAuditInput,
): Promise<boolean> {
  try {
    await db.insert(appReportAuditEvents).values({
      outcome: input.outcome,
      sourceApp: input.sourceApp ?? null,
      eventId: input.eventId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      athleteId: input.athleteId ?? null,
      externalAthleteId: input.externalAthleteId ?? null,
      errorCode: input.errorCode ?? null,
      detail: input.detail?.slice(0, 500) ?? null,
      requestId: input.requestId ?? null,
    });
    return true;
  } catch (error) {
    console.error(
      "[app-reports] audit write failed",
      input.requestId ?? "no-request-id",
      input.outcome,
      error instanceof Error ? error.name : "error",
    );
    return false;
  }
}
