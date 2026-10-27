import { describe, expect, it } from "vitest";
import {
  PARTNER_VERTICALS,
  assessPartnerApplication,
} from "./partner-onboarding";

const valid = {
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

describe("partner application safety gate", () => {
  it("lists recruiting, training, team management, and sports analytics separately", () => {
    expect(PARTNER_VERTICALS.map((vertical) => vertical.id)).toEqual([
      "recruiting",
      "training",
      "team_management",
      "sports_analytics",
    ]);
  });

  it("accepts a narrow proposal for human review but never authorizes a connection", () => {
    expect(assessPartnerApplication(valid)).toMatchObject({
      acceptedForManualReview: true,
      connectionAuthorized: false,
    });
  });

  it.each([
    ["no athlete or guardian opt-in", { athleteOrGuardianOptIn: false }],
    ["no revocation", { revocationSupported: false }],
    ["private health details", { containsSensitiveHealthData: true }],
    ["automatic coach outreach", { automatedCoachOutreach: true }],
    ["unverified merit claim", { claimsIndependentlyVerifiedPerformance: true }],
    ["unknown source authorization", { sharedSecret: "must-not-be-accepted" }],
    ["untrusted website", { privacyPolicyUrl: "http://partner.example/privacy" }],
    ["unsupported evidence", { requestedEvidence: ["health_records"] }],
    ["cross-vertical evidence", { requestedEvidence: ["team_schedule_summary"] }],
    ["duplicate evidence", { requestedEvidence: ["athlete_profile_summary", "athlete_profile_summary"] }],
    ["invalid slug", { providerSlug: "../../admin" }],
  ])("rejects %s before a partner can even enter manual review", (_label, patch) => {
    const result = assessPartnerApplication({ ...valid, ...patch });
    expect(result.acceptedForManualReview).toBe(false);
    expect(result.connectionAuthorized).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
