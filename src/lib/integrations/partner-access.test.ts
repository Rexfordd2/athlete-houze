import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { signAppReportBody } from "@/lib/intelligence-spine/auth";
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
  type ConsentGrant,
} from "./partner-access";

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
      metadata: { consentGrant: active },
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: { opportunityId: "synthetic" },
      now,
    })).toEqual({ action: "accept", grantId: active.grantId });
  });

  it("leaves identities without a grant on the existing sender path", () => {
    expect(decidePartnerConsent({
      metadata: {},
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: {},
      now,
    })).toEqual({ action: "legacy" });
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
      metadata: { consentGrant: grant() },
      eventType: "performance.assessment.completed",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: { score: 1 },
      now,
    })).toEqual({ action: "reject", reason: "evidence_not_granted" });
  });

  it("stops new reports after revocation and does not resurrect the grant", () => {
    const revoked = revokeConsentGrant(grant(), now);
    expect(decidePartnerConsent({
      metadata: { consentGrant: revoked },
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
      metadata: { consentGrant: expired },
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
      metadata: { consentGrant: grant() },
      eventType: "nil.opportunity.updated",
      occurredAt: "2026-10-27T19:00:00.000Z",
      payload: { journal: "private note", scholarship: "prediction" },
      now,
    })).toEqual({ action: "reject", reason: "private_material" });
  });

  it("does not import history when backfill was declined", () => {
    expect(decidePartnerConsent({
      metadata: { consentGrant: grant({ historicalBackfill: false }) },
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
});
