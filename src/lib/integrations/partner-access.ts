import { SOURCE_APPS, type SourceApp } from "@/lib/intelligence-spine/contract";
import {
  assessPartnerApplication,
  PARTNER_EVIDENCE_TYPES,
  type PartnerApplicationManifest,
  type PartnerEvidenceType,
  type PartnerVertical,
} from "./partner-onboarding";

/**
 * Operators approve a registered source and its evidence categories here.
 * Approval does not provision a credential, open an API, or record athlete consent.
 * Slugs outside the signed-report allowlist cannot be added from an application.
 */
export const APPROVED_PARTNER_REGISTRY = [
  {
    sourceApp: "nil_roster",
    vertical: "recruiting",
    evidence: [
      "athlete_profile_summary",
      "verified_recruiting_activity",
      "sport_video_metadata",
    ],
    secretEnv: "APP_REPORT_HMAC_SECRET_NIL_ROSTER",
  },
  {
    sourceApp: "vanta",
    vertical: "sports_analytics",
    evidence: [
      "sport_video_metadata",
      "training_session_summary",
      "performance_assessment",
    ],
    secretEnv: "APP_REPORT_HMAC_SECRET_VANTA",
  },
] as const satisfies readonly {
  sourceApp: SourceApp;
  vertical: PartnerVertical;
  evidence: readonly PartnerEvidenceType[];
  secretEnv: string;
}[];

const PRIVATE_PAYLOAD_KEY =
  /health|injury|medical|diagnosis|illness|journal|conversation|transcript|camera|rawmedia|deal|scholarship|youth/i;

const EVENT_EVIDENCE: Record<string, PartnerEvidenceType> = {
  "performance.assessment.completed": "performance_assessment",
  "performance.metric.recorded": "performance_assessment",
  "performance.personal_best": "performance_assessment",
  "performance.form_flagged": "performance_assessment",
  "performance.training_session.completed": "training_session_summary",
  "athlete.profile.updated": "athlete_profile_summary",
  "recruiting.achievement.added": "verified_recruiting_activity",
  "recruiting.interest.updated": "verified_recruiting_activity",
  "portfolio.asset.added": "sport_video_metadata",
  "nil.opportunity.updated": "verified_recruiting_activity",
  "nil.readiness.updated": "verified_recruiting_activity",
  "gamespeed.round.completed": "training_session_summary",
};

export type ConsentGrant = {
  version: 1;
  grantId: string;
  sourceApp: SourceApp;
  athleteId: string;
  evidenceCategories: PartnerEvidenceType[];
  purpose: string;
  expiresAt: string;
  historicalBackfill: boolean;
  consentedAt: string;
  status: "active" | "revoked";
  revokedAt: string | null;
};

export const PARTNER_PAIRING_COOKIE = "ah_partner_pairing";

const GRANDFATHERED_PARTNER_SOURCES = new Set<string>(["nil_roster", "vanta"]);

/** Date-only consent input is the UTC calendar day, through 23:59:59.999Z. */
export function utcExpirationFromDateInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const expires = new Date(`${value}T23:59:59.999Z`);
  if (Number.isNaN(expires.getTime())) return null;
  return expires.toISOString();
}

export type ConsentDecision =
  | { action: "legacy" }
  | { action: "accept"; grantId: string }
  | { action: "reject"; reason: string };

export function approvedPartner(sourceApp: string) {
  return APPROVED_PARTNER_REGISTRY.find((partner) => partner.sourceApp === sourceApp) ?? null;
}

/** A valid application is still not API access, a credential, or consent. */
export function separatePartnerApproval(manifest: unknown): {
  acceptedForManualReview: boolean;
  connectionAuthorized: false;
  credentialProvisioned: false;
  consentGranted: false;
  errors: string[];
} {
  const assessment = assessPartnerApplication(manifest);
  return {
    acceptedForManualReview: assessment.acceptedForManualReview,
    connectionAuthorized: false,
    credentialProvisioned: false,
    consentGranted: false,
    errors: assessment.errors,
  };
}

/**
 * Registration is limited to the existing source allowlist. An approved
 * application for an unknown slug does not create a sender.
 */
export function registerApprovedProvider(sourceApp: string):
  | {
      ok: true;
      sourceApp: SourceApp;
      apiAccessGranted: false;
      credentialProvisioned: false;
      consentGranted: false;
    }
  | { ok: false; reason: "unregistered_provider" | "not_approved" } {
  if (!(SOURCE_APPS as readonly string[]).includes(sourceApp)) {
    return { ok: false, reason: "unregistered_provider" };
  }
  if (!approvedPartner(sourceApp)) return { ok: false, reason: "not_approved" };
  return {
    ok: true,
    sourceApp: sourceApp as SourceApp,
    apiAccessGranted: false,
    credentialProvisioned: false,
    consentGranted: false,
  };
}

/**
 * Provider-specific secrets stay on that provider. The shared report secret
 * remains only the legacy fallback for NIL Roster and Vanta, which already
 * ship with it. Any other slug receives no secret.
 */
export function providerSigningSecret(
  sourceApp: string,
  env: Record<string, string | undefined>,
): { secret: string; scope: "provider" | "shared_legacy" } | null {
  const partner = approvedPartner(sourceApp);
  if (!partner) return null;
  const specific = env[partner.secretEnv]?.trim();
  if (specific) return { secret: specific, scope: "provider" };
  const shared = env.APP_REPORT_HMAC_SECRET?.trim();
  if (shared) return { secret: shared, scope: "shared_legacy" };
  return null;
}

export function buildConsentGrant(input: {
  grantId: string;
  sourceApp: string;
  selectedAthleteId: string;
  requestedAthleteId: string;
  evidenceCategories: readonly string[];
  purpose: string;
  expiresAt: string;
  historicalBackfill: boolean | null;
  now: Date;
}): { ok: true; grant: ConsentGrant } | { ok: false; reason: string } {
  const partner = approvedPartner(input.sourceApp);
  if (!partner) return { ok: false, reason: "provider_not_approved" };
  if (!input.requestedAthleteId || input.requestedAthleteId !== input.selectedAthleteId) {
    return { ok: false, reason: "athlete_mismatch" };
  }
  if (input.historicalBackfill === null) return { ok: false, reason: "backfill_not_selected" };
  const purpose = input.purpose.trim();
  if (purpose.length < 8 || purpose.length > 280) return { ok: false, reason: "purpose_required" };
  if (input.evidenceCategories.length === 0) return { ok: false, reason: "evidence_required" };
  const categories: PartnerEvidenceType[] = [];
  for (const category of input.evidenceCategories) {
    if (!(PARTNER_EVIDENCE_TYPES as readonly string[]).includes(category)) {
      return { ok: false, reason: "evidence_not_allowed" };
    }
    if (!(partner.evidence as readonly string[]).includes(category)) {
      return { ok: false, reason: "evidence_outside_vertical" };
    }
    if (!categories.includes(category as PartnerEvidenceType)) {
      categories.push(category as PartnerEvidenceType);
    }
  }
  const expiresIso = /^\d{4}-\d{2}-\d{2}$/.test(input.expiresAt)
    ? utcExpirationFromDateInput(input.expiresAt)
    : input.expiresAt;
  const expires = new Date(expiresIso ?? "");
  if (Number.isNaN(expires.getTime()) || expires.getTime() <= input.now.getTime()) {
    return { ok: false, reason: "expiration_required" };
  }
  return {
    ok: true,
    grant: {
      version: 1,
      grantId: input.grantId,
      sourceApp: partner.sourceApp,
      athleteId: input.selectedAthleteId,
      evidenceCategories: categories,
      purpose,
      expiresAt: expires.toISOString(),
      historicalBackfill: input.historicalBackfill,
      consentedAt: input.now.toISOString(),
      status: "active",
      revokedAt: null,
    },
  };
}

export function revokeConsentGrant(grant: ConsentGrant, now: Date): ConsentGrant {
  return { ...grant, status: "revoked", revokedAt: now.toISOString() };
}

export function readConsentGrant(metadata: unknown): ConsentGrant | null {
  if (!metadata || typeof metadata !== "object") return null;
  const grant = (metadata as { consentGrant?: unknown }).consentGrant;
  if (!grant || typeof grant !== "object") return null;
  const record = grant as Partial<ConsentGrant>;
  if (record.version !== 1 || !record.sourceApp || !record.athleteId || !record.expiresAt) return null;
  if (record.status !== "active" && record.status !== "revoked") return null;
  if (!Array.isArray(record.evidenceCategories)) return null;
  return record as ConsentGrant;
}

/** A revoked grant stays revoked. Reconnect must not clear it. */
export function reconnectWouldResurrectRevokedGrant(metadata: unknown): boolean {
  return readConsentGrant(metadata)?.status === "revoked";
}

function payloadHasPrivateMaterial(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const walk = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.some(walk);
    if (!value || typeof value !== "object") return false;
    return Object.entries(value as Record<string, unknown>).some(
      ([key, nested]) => PRIVATE_PAYLOAD_KEY.test(key) || walk(nested),
    );
  };
  return walk(payload);
}

export function decidePartnerConsent(input: {
  grant: ConsentGrant | null;
  grantRecorded: boolean;
  resolvedAthleteId: string;
  sourceApp: string;
  eventType: string;
  occurredAt: string;
  payload: unknown;
  now: Date;
}): ConsentDecision {
  if (!input.grantRecorded) {
    if (GRANDFATHERED_PARTNER_SOURCES.has(input.sourceApp)) return { action: "legacy" };
    return { action: "reject", reason: "consent_required" };
  }
  const grant = input.grant;
  if (!grant || grant.version !== 1) return { action: "reject", reason: "consent_invalid" };
  if (grant.athleteId !== input.resolvedAthleteId) return { action: "reject", reason: "athlete_mismatch" };
  if (grant.sourceApp !== input.sourceApp) return { action: "reject", reason: "provider_mismatch" };
  if (grant.status !== "active") return { action: "reject", reason: "consent_revoked" };
  if (new Date(grant.expiresAt).getTime() <= input.now.getTime()) {
    return { action: "reject", reason: "consent_expired" };
  }
  if (payloadHasPrivateMaterial(input.payload)) {
    return { action: "reject", reason: "private_material" };
  }
  const category = EVENT_EVIDENCE[input.eventType];
  if (!category || !grant.evidenceCategories.includes(category)) {
    return { action: "reject", reason: "evidence_not_granted" };
  }
  if (!grant.historicalBackfill && new Date(input.occurredAt).getTime() < new Date(grant.consentedAt).getTime()) {
    return { action: "reject", reason: "historical_backfill_denied" };
  }
  return { action: "accept", grantId: grant.grantId };
}

export function consentAuthorityAllows(canWriteConsent: boolean): boolean {
  return canWriteConsent;
}

export type PartnerApplicationReview = ReturnType<typeof separatePartnerApproval> & {
  manifest?: PartnerApplicationManifest;
};
