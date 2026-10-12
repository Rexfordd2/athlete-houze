import { and, eq, sql, type SQL } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { appReports } from "@/db/schema";
import { operatingRecomputedPlanHashSql } from "@/lib/operating/tool-dispatch";
import { INTERNAL_SAFE_TASK_TYPES } from "@/lib/operating/types";
import { writeAppReportAudit } from "./audit";
import {
  type AppReportInput,
  validateAppReport,
  APP_REPORT_MAX_BYTES,
  SOURCE_APPS,
  SOURCE_ENVIRONMENTS,
} from "./contract";
import { hashRawBody } from "./auth";
import { resolveAthleteIdentity, touchIdentityLastSync } from "./identity";
import { normalizePayloadMeasurements } from "./units";
import { sanitizeUntrustedReportText } from "./redaction";
import {
  forceNilOpportunityConsent,
  isNilCanaryReport,
  sanitizeNilRosterPayload,
} from "./nil-roster-privacy";
import {
  recordHealthySourceSync,
  recordIngestLatency,
  recordIntelligenceMetric,
} from "./observability";
import { extractSignalsFromReport, persistAthleteSignals } from "@/lib/integrations";

export type IngestResult =
  | {
      status: "accepted" | "duplicated" | "unresolved" | "conflict";
      reportId: string;
      eventId: string;
      athleteId: string | null;
      identityStatus: string;
      duplicate: boolean;
    }
  | {
      status: "rejected";
      errorCode: string;
      errors?: string[];
    };

function sanitizePayload(data: AppReportInput): AppReportInput {
  const payload = { ...data.payload };
  if (payload.summary) {
    payload.summary = sanitizeUntrustedReportText(payload.summary);
  }
  if (payload.title) {
    payload.title = sanitizeUntrustedReportText(payload.title);
  }
  if (payload.measurements?.length) {
    const normalized = normalizePayloadMeasurements(payload.measurements);
    payload.measurements = normalized.map((m) => ({
      name: m.name,
      value: m.value,
      unit: m.unit,
      normalizedUnit: m.normalizedUnit,
      normalizedValue: m.normalizedValue,
    }));
  }
  if (data.sourceApp === "nil_roster") {
    const cleaned = sanitizeNilRosterPayload(payload as Record<string, unknown>);
    const enrollmentKind = isNilCanaryReport({
      externalAthleteId: data.externalAthleteId,
      payload: cleaned,
    })
      ? "canary"
      : "production";
    if (data.eventType === "nil.opportunity.updated") {
      data = {
        ...data,
        payload: cleaned,
        consent: {
          ...data.consent,
          ...forceNilOpportunityConsent({
            sharingScope: data.consent?.sharingScope,
            enrollmentKind,
          }),
        },
      };
      return data;
    }
    return { ...data, payload: cleaned };
  }
  return { ...data, payload };
}

export async function ingestAppReport(
  db: DbExecutor,
  opts: {
    rawBody: string;
    parsedJson: unknown;
    requestId?: string;
  },
): Promise<IngestResult> {
  const started = Date.now();
  if (Buffer.byteLength(opts.rawBody, "utf8") > APP_REPORT_MAX_BYTES) {
    recordIntelligenceMetric("source_events_rejected");
    await writeAppReportAudit(db, {
      outcome: "rejected",
      errorCode: "PAYLOAD_TOO_LARGE",
      requestId: opts.requestId,
    });
    recordIngestLatency(Date.now() - started);
    return { status: "rejected", errorCode: "PAYLOAD_TOO_LARGE" };
  }

  const validated = validateAppReport(opts.parsedJson);
  if (!validated.ok) {
    recordIntelligenceMetric("source_events_rejected");
    await writeAppReportAudit(db, {
      outcome: "rejected",
      errorCode: validated.errorCode,
      detail: validated.errors.slice(0, 5).join("; "),
      requestId: opts.requestId,
    });
    recordIngestLatency(Date.now() - started);
    return {
      status: "rejected",
      errorCode: validated.errorCode,
      errors: validated.errors,
    };
  }

  const data = sanitizePayload(validated.data);
  const bodyHash = hashRawBody(opts.rawBody);

  const existing = await db
    .select({
      id: appReports.id,
      athleteId: appReports.athleteId,
      identityStatus: appReports.identityStatus,
      eventId: appReports.eventId,
    })
    .from(appReports)
    .where(
      and(
        eq(appReports.sourceApp, data.sourceApp),
        eq(appReports.idempotencyKey, data.idempotencyKey),
      ),
    )
    .limit(1);

  if (existing[0]) {
    recordIntelligenceMetric("source_events_duplicated");
    await writeAppReportAudit(db, {
      outcome: "duplicated",
      sourceApp: data.sourceApp,
      eventId: data.eventId,
      idempotencyKey: data.idempotencyKey,
      athleteId: existing[0].athleteId,
      externalAthleteId: data.externalAthleteId,
      requestId: opts.requestId,
    });
    recordIngestLatency(Date.now() - started);
    return {
      status: "duplicated",
      reportId: existing[0].id,
      eventId: existing[0].eventId,
      athleteId: existing[0].athleteId,
      identityStatus: existing[0].identityStatus,
      duplicate: true,
    };
  }

  const identity = await resolveAthleteIdentity(db, {
    sourceApp: data.sourceApp,
    externalAthleteId: data.externalAthleteId,
    claimedAthleteId: data.athleteId ?? null,
  });

  let identityStatus: string;
  let athleteId: string | null = null;
  let processingStatus = "accepted";

  if (identity.status === "linked") {
    identityStatus = "linked";
    athleteId = identity.athleteId;
  } else if (identity.status === "conflict") {
    identityStatus = "conflict";
    // Quarantine: retained for operator review, never projected as linked truth.
    processingStatus = "identity_conflict";
    recordIntelligenceMetric("identity_resolution_failures");
    recordIntelligenceMetric("events_quarantined");
  } else {
    identityStatus = "unresolved";
    processingStatus = "identity_unresolved";
    recordIntelligenceMetric("identity_resolution_failures");
    recordIntelligenceMetric("events_quarantined");
  }

  const [inserted] = await db
    .insert(appReports)
    .values({
      schemaVersion: data.schemaVersion,
      eventId: data.eventId,
      eventType: data.eventType,
      sourceApp: data.sourceApp,
      sourceEnvironment: data.sourceEnvironment,
      externalAthleteId: data.externalAthleteId,
      athleteId,
      identityStatus,
      occurredAt: new Date(data.occurredAt),
      reportedAt: new Date(data.reportedAt),
      idempotencyKey: data.idempotencyKey,
      payload: data.payload as Record<string, unknown>,
      units: data.units,
      provenance: data.provenance as Record<string, unknown>,
      confidence: data.confidence as Record<string, unknown>,
      consent: data.consent as Record<string, unknown>,
      rawBodyHash: bodyHash,
      processingStatus,
    })
    .onConflictDoNothing()
    .returning();

  if (!inserted) {
    // Concurrent duplicate on unique index
    const [race] = await db
      .select()
      .from(appReports)
      .where(
        and(
          eq(appReports.sourceApp, data.sourceApp),
          eq(appReports.idempotencyKey, data.idempotencyKey),
        ),
      )
      .limit(1);
    if (race) {
      await writeAppReportAudit(db, {
        outcome: "duplicated",
        sourceApp: data.sourceApp,
        eventId: data.eventId,
        idempotencyKey: data.idempotencyKey,
        athleteId: race.athleteId,
        externalAthleteId: data.externalAthleteId,
        requestId: opts.requestId,
      });
      return {
        status: "duplicated",
        reportId: race.id,
        eventId: race.eventId,
        athleteId: race.athleteId,
        identityStatus: race.identityStatus,
        duplicate: true,
      };
    }
    return { status: "rejected", errorCode: "VALIDATION_FAILED" };
  }

  const outcome =
    identityStatus === "linked"
      ? "accepted"
      : identityStatus === "conflict"
        ? "conflict"
        : "unresolved";

  await writeAppReportAudit(db, {
    outcome,
    sourceApp: data.sourceApp,
    eventId: data.eventId,
    idempotencyKey: data.idempotencyKey,
    athleteId,
    externalAthleteId: data.externalAthleteId,
    requestId: opts.requestId,
    detail:
      identity.status === "conflict"
        ? identity.note
        : identity.status === "unresolved"
          ? identity.reason
          : null,
  });

  if (outcome === "accepted") {
    recordIntelligenceMetric("source_events_accepted");
    recordHealthySourceSync();
    if (identityStatus === "linked" && data.sourceApp === "nil_roster") {
      await touchIdentityLastSync(db, {
        sourceApp: data.sourceApp,
        externalAthleteId: data.externalAthleteId,
      });
    }
    if (athleteId) {
      try {
        await persistAthleteSignals(db, extractSignalsFromReport(inserted));
      } catch {
        // athlete_signals may not be migrated on this deployment yet.
      }
    }
  }
  recordIngestLatency(Date.now() - started);

  return {
    status: outcome,
    reportId: inserted.id,
    eventId: inserted.eventId,
    athleteId,
    identityStatus,
    duplicate: false,
  };
}

/**
 * Stored shape for one linked, accepted Intelligence report.
 * Sanitization is the same function the generic ingest path uses.
 * Identity rows are not read or written here.
 */
export type PreparedLinkedIntelligenceReport = {
  schemaVersion: string;
  eventId: string;
  eventType: string;
  sourceApp: string;
  sourceEnvironment: string;
  externalAthleteId: string;
  athleteId: string;
  identityStatus: "linked";
  processingStatus: "accepted";
  occurredAt: string;
  reportedAt: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  units: Record<string, string>;
  provenance: Record<string, unknown>;
  confidence: Record<string, unknown>;
  consent: Record<string, unknown>;
};

export function prepareLinkedIntelligenceReport(
  data: AppReportInput,
  athleteId: string,
): PreparedLinkedIntelligenceReport {
  const sanitized = sanitizePayload(data);
  return {
    schemaVersion: sanitized.schemaVersion,
    eventId: sanitized.eventId,
    eventType: sanitized.eventType,
    sourceApp: sanitized.sourceApp,
    sourceEnvironment: sanitized.sourceEnvironment,
    externalAthleteId: sanitized.externalAthleteId,
    athleteId,
    identityStatus: "linked",
    processingStatus: "accepted",
    occurredAt: new Date(sanitized.occurredAt).toISOString(),
    reportedAt: new Date(sanitized.reportedAt).toISOString(),
    idempotencyKey: sanitized.idempotencyKey,
    payload: sanitized.payload as Record<string, unknown>,
    units: sanitized.units ?? {},
    provenance: sanitized.provenance as Record<string, unknown>,
    confidence: (sanitized.confidence ?? {}) as Record<string, unknown>,
    consent: (sanitized.consent ?? {}) as Record<string, unknown>,
  };
}

export function linkedIntelligenceBodyHash(report: PreparedLinkedIntelligenceReport): string {
  return hashRawBody(JSON.stringify(report));
}

function textList(values: readonly string[]): SQL {
  return sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );
}

function guardedStatementRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  if (
    result &&
    typeof result === "object" &&
    "rows" in result &&
    Array.isArray((result as { rows: unknown }).rows)
  ) {
    return (result as { rows: Record<string, unknown>[] }).rows;
  }
  return [];
}

/**
 * Insert one linked app report only while the operating owner, consent,
 * and existing linked identity are current. The gate and the insert are
 * one statement. This does not create or change an external identity.
 */
export async function insertGuardedLinkedAppReport(
  db: DbExecutor,
  input: {
    report: PreparedLinkedIntelligenceReport;
    jobId: string;
    athleteId: string;
    receiptId: string;
    userId: string;
    consentId: string;
    integrityHash: string;
  },
): Promise<string | null> {
  const report = input.report;
  const sources = textList(SOURCE_APPS);
  const environments = textList(SOURCE_ENVIRONMENTS);
  const taskTypes = textList(INTERNAL_SAFE_TASK_TYPES);
  const bodyHash = linkedIntelligenceBodyHash(report);
  const inserted = await db.execute(sql`
    WITH gates AS (
      SELECT job.id
      FROM operating_jobs AS job
      JOIN evidence_receipts AS receipts
        ON receipts.id = ${input.receiptId}::uuid
       AND receipts.job_id = job.id
       AND receipts.athlete_id = job.athlete_id
      WHERE job.id = ${input.jobId}::uuid
        AND job.athlete_id = ${input.athleteId}::uuid
        AND job.user_id = ${input.userId}::uuid
        AND job.consent_id = ${input.consentId}::uuid
        AND job.state = 'waiting_external'
        AND receipts.verification_status = 'source_attested'
        AND receipts.app_report_id IS NULL
        AND receipts.integrity_hash = ${input.integrityHash}::text
        AND receipts.consent_id = job.consent_id
        AND receipts.source_system = ${report.sourceApp}::text
        AND receipts.idempotency_key = ${report.idempotencyKey}::text
        AND receipts.status = 'completed'
        AND job.result_ref->'execution'->>'status' = 'waiting_external'
        AND job.result_ref->'execution'->>'toolStatus' = 'completed'
        AND job.result_ref->'execution'->>'sourceSystem' = ${report.sourceApp}::text
        AND job.result_ref->'execution'->>'sourceSystem' IN (${sources})
        AND job.result_ref->'execution'->>'sourceEnvironment' = ${report.sourceEnvironment}::text
        AND job.result_ref->'execution'->>'sourceEnvironment' IN (${environments})
        AND job.result_ref->'execution'->>'integrityHash' = receipts.integrity_hash
        AND job.result_ref->'execution'->>'idempotencyKey' = receipts.idempotency_key
        AND job.result_ref->'execution'->>'planHash' = job.authorization_plan_hash
        AND job.result_ref->>'planHash' = job.authorization_plan_hash
        AND ${operatingRecomputedPlanHashSql("job")} = job.authorization_plan_hash
        AND job.result_ref->'execution'->>'proposalVersion' = job.proposal_version::text
        AND (
          (
            job.task_type IN (${taskTypes})
            AND job.authorization_policy = 'internal_safe'
            AND job.review_state = 'not_required'
            AND job.approved_proposal_hash IS NULL
          )
          OR
          (
            NOT (
              job.task_type IN (${taskTypes})
              AND job.authorization_policy = 'internal_safe'
            )
            AND job.review_state = 'approved'
            AND job.approved_proposal_hash IS NOT NULL
          )
        )
        AND EXISTS (
          SELECT 1
          FROM athlete_user_relationships AS owner_rel
          WHERE owner_rel.user_id = job.user_id
            AND owner_rel.athlete_id = job.athlete_id
            AND owner_rel.status = 'active'
        )
        AND EXISTS (
          SELECT 1
          FROM operating_consents AS active_consent
          WHERE active_consent.id = job.consent_id
            AND active_consent.user_id = job.user_id
            AND active_consent.athlete_id = job.athlete_id
            AND active_consent.status = 'active'
        )
        AND (
          SELECT count(*)
          FROM athlete_external_identities AS identity_row
          WHERE identity_row.source_app = ${report.sourceApp}::text
            AND identity_row.external_athlete_id = ${report.externalAthleteId}::text
            AND identity_row.athlete_id = job.athlete_id
            AND identity_row.status = 'linked'
        ) = 1
      FOR UPDATE OF job, receipts
    ),
    inserted AS (
      INSERT INTO app_reports (
        schema_version,
        event_id,
        event_type,
        source_app,
        source_environment,
        external_athlete_id,
        athlete_id,
        identity_status,
        occurred_at,
        reported_at,
        idempotency_key,
        payload,
        units,
        provenance,
        confidence,
        consent,
        raw_body_hash,
        processing_status
      )
      SELECT
        ${report.schemaVersion}::text,
        ${report.eventId}::text,
        ${report.eventType}::text,
        ${report.sourceApp}::text,
        ${report.sourceEnvironment}::text,
        ${report.externalAthleteId}::text,
        ${report.athleteId}::uuid,
        'linked',
        ${report.occurredAt}::timestamptz,
        ${report.reportedAt}::timestamptz,
        ${report.idempotencyKey}::text,
        ${JSON.stringify(report.payload)}::jsonb,
        ${JSON.stringify(report.units)}::jsonb,
        ${JSON.stringify(report.provenance)}::jsonb,
        ${JSON.stringify(report.confidence)}::jsonb,
        ${JSON.stringify(report.consent)}::jsonb,
        ${bodyHash}::text,
        'accepted'
      FROM gates
      ON CONFLICT DO NOTHING
      RETURNING id
    )
    SELECT id FROM inserted
  `);
  const id = guardedStatementRows(inserted)[0]?.id;
  return typeof id === "string" && id.length > 0 ? id : null;
}
