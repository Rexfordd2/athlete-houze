/**
 * Canonical evidence-event naming used by the production Intelligence contract.
 *
 * Storage and the 1.0.0 wire format continue to use sourceApp / reportedAt /
 * payload / athleteId. Callers may send either naming convention; this module
 * normalizes inbound payloads before schema validation.
 */

export const EVIDENCE_CATEGORIES = [
  "performance",
  "recruiting",
  "portfolio",
  "brand_nil",
  "academic_status",
  "session_intake",
  "other",
] as const;

export type EvidenceCategory = (typeof EVIDENCE_CATEGORIES)[number];

export const VERIFICATION_STATUSES = [
  "unverified",
  "source_attested",
  "operator_verified",
  "disputed",
  "rejected",
] as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export type CanonicalEvidenceEvent = {
  eventId: string;
  eventType: string;
  schemaVersion: string;
  sourceSystem: string;
  sourceRecordId: string;
  canonicalAthleteId?: string;
  occurredAt: string;
  receivedAt: string;
  evidenceCategory: EvidenceCategory;
  evidencePayload: Record<string, unknown>;
  provenance: Record<string, unknown>;
  verificationStatus: VerificationStatus;
  confidence: Record<string, unknown>;
  consentScope: string;
  idempotencyKey: string;
  correlationId?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/** Infer a coarse evidence category from eventType when callers omit it. */
export function inferEvidenceCategory(eventType: string): EvidenceCategory {
  if (eventType.startsWith("performance.")) return "performance";
  if (eventType.startsWith("recruiting.")) return "recruiting";
  if (eventType.startsWith("portfolio.") || eventType.startsWith("athlete.profile")) {
    return "portfolio";
  }
  if (eventType.startsWith("brand.") || eventType.startsWith("nil.")) {
    return "brand_nil";
  }
  if (eventType.startsWith("session.")) return "session_intake";
  if (eventType.startsWith("gamespeed.")) return "performance";
  if (eventType.startsWith("academic.")) return "academic_status";
  return "other";
}

/**
 * Accept both canonical and legacy field names and produce a 1.0.0-shaped
 * object for `validateAppReport`. Unknown keys are preserved for Zod `.strict()`
 * to reject intentionally.
 */
export function normalizeIncomingEvidenceEvent(input: unknown): unknown {
  if (!isRecord(input)) return input;

  const sourceApp =
    asString(input.sourceApp) ?? asString(input.sourceSystem);
  const athleteId =
    asString(input.athleteId) ?? asString(input.canonicalAthleteId);
  const reportedAt =
    asString(input.reportedAt) ?? asString(input.receivedAt);
  const payload = isRecord(input.payload)
    ? input.payload
    : isRecord(input.evidencePayload)
      ? input.evidencePayload
      : input.payload ?? input.evidencePayload;

  const consentIncoming = isRecord(input.consent) ? { ...input.consent } : {};
  const consentScope =
    asString(input.consentScope) ?? asString(consentIncoming.sharingScope);
  if (consentScope) {
    consentIncoming.sharingScope = consentScope;
  }

  const eventType = asString(input.eventType) ?? "";
  const requestedCategory = asString(input.evidenceCategory);
  const evidenceCategory =
    requestedCategory &&
    (EVIDENCE_CATEGORIES as readonly string[]).includes(requestedCategory)
      ? requestedCategory
      : eventType
        ? inferEvidenceCategory(eventType)
        : undefined;
  const verificationStatus =
    asString(input.verificationStatus) ?? "source_attested";
  const sourceRecordId =
    asString(input.sourceRecordId) ?? asString(input.eventId);
  const correlationId = asString(input.correlationId);

  const provenance: Record<string, unknown> = isRecord(input.provenance)
    ? { ...input.provenance }
    : { sourceReferences: [] };

  if (sourceRecordId) provenance.sourceRecordId = sourceRecordId;
  if (correlationId) provenance.correlationId = correlationId;
  if (evidenceCategory) provenance.evidenceCategory = evidenceCategory;
  if (verificationStatus) provenance.verificationStatus = verificationStatus;

  const normalized: Record<string, unknown> = {
    ...input,
    sourceApp,
    athleteId,
    reportedAt,
    payload,
    consent: Object.keys(consentIncoming).length > 0 ? consentIncoming : input.consent,
    provenance,
  };

  // Strip canonical-only aliases so `.strict()` accepts the 1.0.0 shape.
  delete normalized.sourceSystem;
  delete normalized.canonicalAthleteId;
  delete normalized.receivedAt;
  delete normalized.evidencePayload;
  delete normalized.consentScope;
  delete normalized.evidenceCategory;
  delete normalized.verificationStatus;
  delete normalized.sourceRecordId;
  delete normalized.correlationId;

  return normalized;
}

export function toCanonicalEvidenceEvent(report: {
  eventId: string;
  eventType: string;
  schemaVersion: string;
  sourceApp: string;
  athleteId?: string | null;
  occurredAt: string;
  reportedAt: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  provenance?: Record<string, unknown> | null;
  confidence?: Record<string, unknown> | null;
  consent?: Record<string, unknown> | null;
}): CanonicalEvidenceEvent {
  const provenance = report.provenance ?? {};
  const consent = report.consent ?? {};
  const evidenceCategory =
    (asString(provenance.evidenceCategory) as EvidenceCategory | undefined) ??
    inferEvidenceCategory(report.eventType);
  const verificationStatus =
    (asString(provenance.verificationStatus) as VerificationStatus | undefined) ??
    "source_attested";

  return {
    eventId: report.eventId,
    eventType: report.eventType,
    schemaVersion: report.schemaVersion,
    sourceSystem: report.sourceApp,
    sourceRecordId:
      asString(provenance.sourceRecordId) ?? report.eventId,
    canonicalAthleteId: report.athleteId ?? undefined,
    occurredAt: report.occurredAt,
    receivedAt: report.reportedAt,
    evidenceCategory,
    evidencePayload: report.payload,
    provenance,
    verificationStatus,
    confidence: report.confidence ?? {},
    consentScope: asString(consent.sharingScope) ?? "unknown",
    idempotencyKey: report.idempotencyKey,
    correlationId: asString(provenance.correlationId),
  };
}
