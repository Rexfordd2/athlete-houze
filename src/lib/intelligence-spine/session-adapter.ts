/**
 * Internal Athlete Houze session evidence adapter.
 *
 * Builds canonical-shaped evidence events from session signals for in-memory
 * Intelligence projections. Does not persist, upload, publish, or share.
 * Persistence remains blocked until private-profile / migration gates pass.
 */

import { createHash, randomUUID } from "node:crypto";
import type { AppReportInput } from "./contract";
import { normalizeIncomingEvidenceEvent } from "./canonical";
import { validateAppReport } from "./contract";

export type SessionEvidenceSignal = {
  eventType:
    | "session.intake.completed"
    | "session.recruiting_board.scored"
    | "session.portfolio_preview.generated"
    | "session.command_center.updated";
  /** Opaque session token — never a personal identifier. */
  sessionKey: string;
  occurredAt?: string;
  summary?: string;
  /** Counts / readiness flags only — no school, email, phone, or name. */
  metrics?: Record<string, number | boolean>;
  correlationId?: string;
};

export type SessionEvidenceBuildResult =
  | { ok: true; event: AppReportInput; persistAllowed: false }
  | { ok: false; errorCode: string; errors: string[] };

function opaqueExternalId(sessionKey: string): string {
  return `session:${createHash("sha256").update(sessionKey).digest("hex").slice(0, 24)}`;
}

/**
 * Convert a session signal into a validated athlete_houze evidence event.
 * Always returns persistAllowed: false — callers must not write to app_reports
 * from the signed-out session journey.
 */
export function buildSessionEvidenceEvent(
  signal: SessionEvidenceSignal,
): SessionEvidenceBuildResult {
  const occurredAt = signal.occurredAt ?? new Date().toISOString();
  const externalAthleteId = opaqueExternalId(signal.sessionKey);
  const eventId = `ah-session-${randomUUID()}`;

  const candidate = normalizeIncomingEvidenceEvent({
    schemaVersion: "1.0.0",
    eventId,
    eventType: signal.eventType,
    sourceSystem: "athlete_houze",
    sourceEnvironment: "test",
    externalAthleteId,
    occurredAt,
    receivedAt: occurredAt,
    sourceRecordId: eventId,
    correlationId: signal.correlationId,
    evidenceCategory: "session_intake",
    verificationStatus: "unverified",
    consentScope: "restricted",
    idempotencyKey: `${signal.eventType}:${externalAthleteId}:${occurredAt.slice(0, 16)}`,
    evidencePayload: {
      title: "Session evidence",
      summary: signal.summary ?? "Session-only signal (not durable)",
      metrics: signal.metrics,
      tags: ["session-only", "not-persisted"],
    },
    provenance: {
      sourceReferences: [
        { type: "session_signal", id: externalAthleteId, label: "Session" },
      ],
      deviceOrSystem: "athlete-houze-session-adapter",
    },
    confidence: { dataQuality: "low", score: 0.4, notes: "session_only" },
  });

  const validated = validateAppReport(candidate);
  if (!validated.ok) {
    return {
      ok: false,
      errorCode: validated.errorCode,
      errors: validated.errors,
    };
  }

  return { ok: true, event: validated.data, persistAllowed: false };
}

/** Explicit fail-closed gate for any future persistence path. */
export function assertSessionEvidenceNotPersisted(): {
  persistAllowed: false;
  reason: string;
} {
  return {
    persistAllowed: false,
    reason:
      "Session evidence must not be written to app_reports while private profile saving and production Intelligence migrations remain gated.",
  };
}
