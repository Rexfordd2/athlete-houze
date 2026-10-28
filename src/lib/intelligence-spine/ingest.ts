import { and, eq } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { appReports } from "@/db/schema";
import { decidePartnerConsent } from "@/lib/integrations/partner-access";
import { readAuthoritativePartnerGrant } from "@/lib/integrations/partner-consent-store";
import { writeAppReportAudit } from "./audit";
import {
  type AppReportInput,
  validateAppReport,
  APP_REPORT_MAX_BYTES,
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
import { effectiveSourceEnvironment } from "./receiver-environment";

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
    const lookup = await readAuthoritativePartnerGrant(db, identity.athleteId, data.sourceApp);
    if (!lookup.ok) {
      await writeAppReportAudit(db, {
        outcome: "rejected",
        sourceApp: data.sourceApp,
        eventId: data.eventId,
        idempotencyKey: data.idempotencyKey,
        athleteId: null,
        externalAthleteId: data.externalAthleteId,
        errorCode: "CONSENT_STORE_UNAVAILABLE",
        requestId: opts.requestId,
      });
      recordIngestLatency(Date.now() - started);
      return { status: "rejected", errorCode: "CONSENT_STORE_UNAVAILABLE" };
    }
    const consent = decidePartnerConsent({
      grant: lookup.recorded ? lookup.grant : null,
      grantRecorded: lookup.recorded,
      resolvedAthleteId: identity.athleteId,
      sourceApp: data.sourceApp,
      eventType: data.eventType,
      occurredAt: data.occurredAt,
      payload: data.payload,
      now: new Date(),
    });
    if (consent.action === "reject" && consent.reason === "private_material") {
      await writeAppReportAudit(db, {
        outcome: "rejected",
        sourceApp: data.sourceApp,
        eventId: data.eventId,
        idempotencyKey: data.idempotencyKey,
        athleteId: null,
        externalAthleteId: data.externalAthleteId,
        errorCode: "PRIVATE_MATERIAL",
        requestId: opts.requestId,
      });
      recordIngestLatency(Date.now() - started);
      return { status: "rejected", errorCode: "PRIVATE_MATERIAL" };
    }
    if (consent.action === "reject") {
      identityStatus = "consent_rejected";
      processingStatus = "consent_rejected";
      recordIntelligenceMetric("events_quarantined");
    } else {
      identityStatus = "linked";
      athleteId = identity.athleteId;
    }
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

  const environment = effectiveSourceEnvironment(data.sourceEnvironment);
  const provenance = environment.capped
    ? { ...(data.provenance as Record<string, unknown>), claimedSourceEnvironment: data.sourceEnvironment }
    : (data.provenance as Record<string, unknown>);

  const [inserted] = await db
    .insert(appReports)
    .values({
      schemaVersion: data.schemaVersion,
      eventId: data.eventId,
      eventType: data.eventType,
      sourceApp: data.sourceApp,
      sourceEnvironment: environment.stored,
      externalAthleteId: data.externalAthleteId,
      athleteId,
      identityStatus,
      occurredAt: new Date(data.occurredAt),
      reportedAt: new Date(data.reportedAt),
      idempotencyKey: data.idempotencyKey,
      payload: data.payload as Record<string, unknown>,
      units: data.units,
      provenance,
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
