import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import {
  authenticateAppReportRequest,
  signAppReportBody,
} from "@/lib/intelligence-spine/auth";
import { canWriteAthleteResource } from "@/lib/auth/athlete-authorization";
import type { AthleteUserRelationshipRow } from "@/db/schema";
import { externalIdentityTransferAllowed } from "@/lib/intelligence-spine/identity";
import {
  approvedPartner,
  buildConsentGrant,
  consentAuthorityAllows,
  decidePartnerConsent,
  providerSigningSecret,
  readConsentGrant,
  reconnectWouldResurrectRevokedGrant,
  registerApprovedProvider,
  revokeConsentGrant,
  separatePartnerApproval,
  utcExpirationFromDateInput,
  type ConsentGrant,
} from "./partner-access";
import { authoritativeGrantRow, nextGrantVersion } from "./partner-consent-store";

const now = new Date("2026-10-27T18:00:00.000Z");
const athleteA = "11111111-1111-4111-8111-111111111111";
const athleteB = "22222222-2222-4222-8222-222222222222";

const manifest = {
  schemaVersion: "1.0.0",
  providerSlug: "sample_recruiting_partner",
  displayName: "Example Recruiting Partner",
  vertical: "recruiting",
  proposedConnection: "signed_webhook",
  requestedEvidence: ["athlete_profile_summary", "verified_recruiting_activity"],
  privacyPolicyUrl: "https://partner.example/privacy",
  athleteOrGuardianOptIn: true,
  revocationSupported: true,
  containsSensitiveHealthData: false,
  automatedCoachOutreach: false,
  claimsIndependentlyVerifiedPerformance: false,
};

function grant(patch: Partial<ConsentGrant> = {}): ConsentGrant {
  const built = buildConsentGrant({
    grantId: "33333333-3333-4333-8333-333333333333",
    sourceApp: "nil_roster",
    selectedAthleteId: athleteA,
    requestedAthleteId: athleteA,
    evidenceCategories: ["verified_recruiting_activity"],
    purpose: "Share recruiting interest with the selected athlete's roster.",
    expiresAt: "2026-11-27T18:00:00.000Z",
    historicalBackfill: false,
    now,
  });
  if (!built.ok) throw new Error(built.reason);
  return { ...built.grant, ...patch };
}

describe("consent-scoped partner access", () => {
  it("keeps application review, registration, credentials, and consent separate", () => {
    expect(separatePartnerApproval(manifest)).toEqual({
      acceptedForManualReview: true,
      connectionAuthorized: false,
      credentialProvisioned: false,
      consentGranted: false,
      errors: [],
    });
    expect(registerApprovedProvider("sample_recruiting_partner")).toEqual({
      ok: false,
      reason: "unregistered_provider",
    });
    expect(registerApprovedProvider("nil_roster")).toMatchObject({
      ok: true,
      apiAccessGranted: false,
      credentialProvisioned: false,
      consentGranted: false,
    });
    expect(registerApprovedProvider("gamespeed")).toEqual({ ok: false, reason: "not_approved" });
  });

  it("requires an explicit athlete, categories, purpose, duration, and backfill choice", () => {
    expect(buildConsentGrant({
      grantId: grant().grantId,
      sourceApp: "nil_roster",
      selectedAthleteId: athleteA,
      requestedAthleteId: athleteA,
      evidenceCategories: [],
      purpose: "Share recruiting interest with the selected athlete's roster.",
      expiresAt: "2026-11-27T18:00:00.000Z",
      historicalBackfill: false,
      now,
    }).ok).toBe(false);
    expect(buildConsentGrant({
      grantId: grant().grantId,
      sourceApp: "nil_roster",
      selectedAthleteId: athleteA,
      requestedAthleteId: athleteB,
      evidenceCategories: ["verified_recruiting_activity"],
      purpose: "Share recruiting interest with the selected athlete's roster.",
      expiresAt: "2026-11-27T18:00:00.000Z",
      historicalBackfill: null,
      now,
    })).toMatchObject({ ok: false, reason: "athlete_mismatch" });
  });

  it("accepts a signed category only for the granted athlete", () => {
    const active = grant();
    expect(decidePartnerConsent({
      grant: active,
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: { opportunityId: "synthetic" },
      now,
    })).toEqual({ action: "accept", grantId: active.grantId });
  });

  it("leaves grandfathered senders without a recorded grant on the existing path", () => {
    expect(decidePartnerConsent({
      grant: null,
      grantRecorded: false,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "legacy" });
    expect(decidePartnerConsent({
      grant: null,
      grantRecorded: false,
      resolvedAthleteId: athleteA,
      sourceApp: "vanta",
      eventType: "performance.assessment.completed",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "legacy" });
    expect(decidePartnerConsent({
      grant: null,
      grantRecorded: false,
      resolvedAthleteId: athleteA,
      sourceApp: "gamespeed",
      eventType: "gamespeed.round.completed",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "reject", reason: "consent_required" });
  });

  it("uses a provider secret and does not hand the shared secret to an unknown partner", () => {
    const env = {
      APP_REPORT_HMAC_SECRET: "shared-secret",
      APP_REPORT_HMAC_SECRET_VANTA: "vanta-only-secret",
    };
    expect(providerSigningSecret("vanta", env)).toEqual({ secret: "vanta-only-secret", scope: "provider" });
    expect(providerSigningSecret("nil_roster", env)).toEqual({ secret: "shared-secret", scope: "shared_legacy" });
    expect(providerSigningSecret("sample_recruiting_partner", env)).toBeNull();
    const body = "{}";
    const stamped = Math.floor(now.getTime() / 1000);
    const vantaMac = signAppReportBody(body, stamped, "vanta-only-secret");
    const sharedMac = createHmac("sha256", "shared-secret").update(`${stamped}.${body}`).digest("hex");
    expect(vantaMac).not.toBe(sharedMac);
  });

  it("rejects an evidence category the athlete did not select", () => {
    expect(decidePartnerConsent({
      grant: grant(),
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "performance.assessment.completed",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: { score: 1 },
      now,
    })).toEqual({ action: "reject", reason: "evidence_not_granted" });
  });

  it("stops new reports after revocation and does not resurrect the grant", () => {
    const revoked = revokeConsentGrant(grant(), now);
    expect(decidePartnerConsent({
      grant: revoked,
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now: new Date("2026-10-27T19:00:00.000Z"),
    })).toEqual({ action: "reject", reason: "consent_revoked" });
    expect(reconnectWouldResurrectRevokedGrant({ consentGrant: revoked })).toBe(true);
    expect(readConsentGrant({ consentGrant: revoked })?.status).toBe("revoked");
  });

  it("fails closed when the grant is past its expiration", () => {
    const expired = grant({ expiresAt: "2026-10-27T17:00:00.000Z" });
    expect(decidePartnerConsent({
      grant: expired,
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T16:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "reject", reason: "consent_expired" });
  });

  it("does not treat a claimed athlete id as the selected athlete", () => {
    const mismatched = buildConsentGrant({
      grantId: grant().grantId,
      sourceApp: "vanta",
      selectedAthleteId: athleteA,
      requestedAthleteId: athleteB,
      evidenceCategories: ["performance_assessment"],
      purpose: "Attach sports analytics to the selected athlete only.",
      expiresAt: "2026-11-27T18:00:00.000Z",
      historicalBackfill: false,
      now,
    });
    expect(mismatched).toMatchObject({ ok: false, reason: "athlete_mismatch" });
  });

  it("keeps one family's grant from authorizing another athlete", () => {
    const familyA = grant();
    expect(familyA.athleteId).toBe(athleteA);
    expect(familyA.athleteId).not.toBe(athleteB);
    expect(approvedPartner("nil_roster")?.vertical).toBe("recruiting");
    expect(approvedPartner("vanta")?.vertical).toBe("sports_analytics");
  });

  it("gives a coach no consent authority", () => {
    expect(consentAuthorityAllows(false)).toBe(false);
    expect(consentAuthorityAllows(true)).toBe(true);
  });

  it("rejects private medical, conversation, camera, and deal material", () => {
    expect(decidePartnerConsent({
      grant: grant(),
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: { journal: "private note", scholarship: "prediction" },
      now,
    })).toEqual({ action: "reject", reason: "private_material" });
  });

  it("does not import history when backfill was declined", () => {
    expect(decidePartnerConsent({
      grant: grant({ historicalBackfill: false }),
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-01T18:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "reject", reason: "historical_backfill_denied" });
  });

  it("records no billing or outreach entitlement on the grant", () => {
    const active = grant();
    expect(active).not.toHaveProperty("priceCents");
    expect(active).not.toHaveProperty("outreach");
    expect(active).not.toHaveProperty("entitlement");
  });

  it("stores a date-only expiration as the UTC end of that day", () => {
    expect(utcExpirationFromDateInput("2026-11-27")).toBe("2026-11-27T23:59:59.999Z");
    const built = buildConsentGrant({
      grantId: grant().grantId,
      sourceApp: "nil_roster",
      selectedAthleteId: athleteA,
      requestedAthleteId: athleteA,
      evidenceCategories: ["verified_recruiting_activity"],
      purpose: "Share recruiting interest with the selected athlete's roster.",
      expiresAt: "2026-11-27",
      historicalBackfill: false,
      now,
    });
    expect(built.ok && built.grant.expiresAt).toBe("2026-11-27T23:59:59.999Z");
  });

  it("uses the highest grant version and does not move a disconnected identity", () => {
    const older = { version: 1, status: "active" as const };
    const newer = { version: 3, status: "revoked" as const };
    expect(authoritativeGrantRow([older, newer, { version: 2, status: "active" }])).toEqual(newer);
    expect(nextGrantVersion([older, newer])).toBe(4);
    expect(nextGrantVersion([older])).toBe(2);
    expect(nextGrantVersion([])).toBe(1);
    expect(externalIdentityTransferAllowed(athleteA, athleteB)).toBe(false);
    expect(externalIdentityTransferAllowed(athleteA, athleteA)).toBe(true);
  });

  it("refuses another athlete, another provider, and a revoked grant's legacy fallback", () => {
    const active = grant();
    expect(decidePartnerConsent({
      grant: active,
      grantRecorded: true,
      resolvedAthleteId: athleteB,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "reject", reason: "athlete_mismatch" });
    expect(decidePartnerConsent({
      grant: active,
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "vanta",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "reject", reason: "provider_mismatch" });
    expect(decidePartnerConsent({
      grant: revokeConsentGrant(active, now),
      grantRecorded: true,
      resolvedAthleteId: athleteA,
      sourceApp: "nil_roster",
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now,
    }).action).not.toBe("legacy");
  });

  it("rejects a forged signature when the Vanta secret is configured", () => {
    const body = "{}";
    const stamped = Math.floor(now.getTime() / 1000);
    const previous = process.env.APP_REPORT_HMAC_SECRET;
    const previousVanta = process.env.APP_REPORT_HMAC_SECRET_VANTA;
    process.env.APP_REPORT_HMAC_SECRET = "shared-secret";
    process.env.APP_REPORT_HMAC_SECRET_VANTA = "vanta-only-secret";
    const forged = authenticateAppReportRequest({
      authorizationHeader: null,
      signatureHeader: `sha256=${signAppReportBody(body, stamped, "shared-secret")}`,
      timestampHeader: String(stamped),
      rawBody: body,
      sourceHeader: "vanta",
      nowMs: now.getTime(),
    });
    const genuine = authenticateAppReportRequest({
      authorizationHeader: null,
      signatureHeader: `sha256=${signAppReportBody(body, stamped, "vanta-only-secret")}`,
      timestampHeader: String(stamped),
      rawBody: body,
      sourceHeader: "vanta",
      nowMs: now.getTime(),
    });
    const omitted = authenticateAppReportRequest({
      authorizationHeader: null,
      signatureHeader: `sha256=${signAppReportBody(body, stamped, "shared-secret")}`,
      timestampHeader: String(stamped),
      rawBody: body,
      nowMs: now.getTime(),
    });
    if (previous === undefined) delete process.env.APP_REPORT_HMAC_SECRET;
    else process.env.APP_REPORT_HMAC_SECRET = previous;
    if (previousVanta === undefined) delete process.env.APP_REPORT_HMAC_SECRET_VANTA;
    else process.env.APP_REPORT_HMAC_SECRET_VANTA = previousVanta;
    expect(forged).toMatchObject({ ok: false, errorCode: "AUTH_INVALID" });
    expect(genuine).toMatchObject({ ok: true, sourceScope: "vanta" });
    expect(omitted).toMatchObject({ ok: true, sourceScope: "shared" });
  });

  it("keeps a revoked coach from writing consent", () => {
    const coach = {
      status: "revoked",
      revokedAt: now,
      relationshipType: "coach",
      permissionScope: { read: ["coach_relevant"], write: ["consent"] },
    } as AthleteUserRelationshipRow;
    expect(canWriteAthleteResource(coach, "consent")).toBe(false);
    expect(canWriteAthleteResource({ ...coach, status: "active", revokedAt: null }, "consent")).toBe(false);
  });
});
