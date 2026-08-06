import type { DbExecutor } from "@/db/client";
import { appReportAuditEvents } from "@/db/schema";

export type AuditOutcome =
  | "accepted"
  | "rejected"
  | "duplicated"
  | "unresolved"
  | "conflict";

/** Never log secrets or full payloads. */
export async function writeAppReportAudit(
  db: DbExecutor,
  input: {
    outcome: AuditOutcome;
    sourceApp?: string | null;
    eventId?: string | null;
    idempotencyKey?: string | null;
    athleteId?: string | null;
    externalAthleteId?: string | null;
    errorCode?: string | null;
    detail?: string | null;
    requestId?: string | null;
  },
): Promise<void> {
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
}
