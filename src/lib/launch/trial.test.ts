import { describe, expect, it } from "vitest";
import {
  CONSULTING,
  FREE_ATHLETE_ACCESS,
  PRICE_TEST_GATE,
  PROOF_SPRINT,
  PROOF_SPRINT_PREMIUM_TRIAL,
} from "@/lib/launch/offer";
import {
  buildCandidateProofSprintTrialGrant,
  readyForProofSprintTrial,
  type VerifiedTrialEvidence,
} from "@/lib/launch/trial";
import {
  grantIsEffective,
  hasEntitlement,
  resolveEntitlements,
  type AccessGrant,
} from "@/lib/access";

const evidence: VerifiedTrialEvidence = {
  settledOfflinePayment: true,
  paymentStatus: "paid_offline",
  currentAthleteConsent: true,
  proofSprintCaseAccepted: true,
  verifiedVantaAccountAccess: true,
  verifiedNilRosterAccountAccess: true,
  independentlyReviewedByOperator: true,
};

const freeGrant: AccessGrant = {
  subjectType: "user",
  subjectId: "account-1",
  planCode: "free",
  source: "implicit",
  status: "active",
};

describe("in-person Proof Sprint commercial contract", () => {
  it("keeps core access free and separates consulting", () => {
    expect(FREE_ATHLETE_ACCESS.athleteHouzeBasic).toBe(true);
    expect(FREE_ATHLETE_ACCESS.gameSpeedPublic).toBe(true);
    expect(FREE_ATHLETE_ACCESS.purchaseRequired).toBe(false);
    expect(PROOF_SPRINT.priceCents).toBe(15_000);
    expect(PRICE_TEST_GATE.currentPriceCents).toBe(15_000);
    expect(CONSULTING.priceCentsPerHour).toBe(6_500);
    expect(CONSULTING.includedWithProofSprint).toBe(false);
  });

  it("starts a 60-day candidate grant only when every independent check passes", () => {
    expect(readyForProofSprintTrial(evidence)).toBe(true);
    const grant = buildCandidateProofSprintTrialGrant({
      subjectAthleteId: "athlete-1",
      activatedAt: "2026-10-08T20:00:00.000Z",
      evidence,
    });
    expect(grant).not.toBeNull();
    expect(grant?.planCode).toBe("proof_sprint_trial");
    expect(grant?.subjectType).toBe("athlete");
    expect(grant?.subjectId).toBe("athlete-1");
    expect(grant?.startsAt).toBe("2026-10-08T20:00:00.000Z");
    expect(grant?.endsAt).toBe("2026-12-07T20:00:00.000Z");
    const during = resolveEntitlements({
      grants: [freeGrant, grant!],
      now: new Date("2026-10-09T00:00:00Z"),
    });
    expect(hasEntitlement(during, "intelligence.cross_source")).toBe(true);
    expect(hasEntitlement(during, "campus.dashboard")).toBe(false);
    expect(hasEntitlement(during, "intelligence.advanced")).toBe(false);
    const after = resolveEntitlements({
      grants: [freeGrant, grant!],
      now: new Date("2026-12-07T20:00:00.000Z"),
    });
    expect(hasEntitlement(after, "intelligence.cross_source")).toBe(false);
    expect(hasEntitlement(after, "athlete_graph.basic")).toBe(true);
  });

  it.each([
    { label: "complimentary", change: { paymentStatus: "comped" as const } },
    { label: "deposit only", change: { paymentStatus: "deposit_recorded" as const } },
    { label: "refunded", change: { paymentStatus: "refunded" as const } },
    { label: "unsettled", change: { settledOfflinePayment: false } },
    { label: "unaccepted case", change: { proofSprintCaseAccepted: false } },
    { label: "missing consent", change: { currentAthleteConsent: false } },
    { label: "missing Vanta activation", change: { verifiedVantaAccountAccess: false } },
    { label: "missing NIL Roster activation", change: { verifiedNilRosterAccountAccess: false } },
    { label: "no operator review", change: { independentlyReviewedByOperator: false } },
  ])("fails closed for $label", ({ change }) => {
    expect(buildCandidateProofSprintTrialGrant({
      subjectAthleteId: "athlete-1",
      activatedAt: "2026-10-08T20:00:00Z",
      evidence: { ...evidence, ...change },
    })).toBeNull();
  });

  it("rejects missing identity and malformed activation times", () => {
    expect(buildCandidateProofSprintTrialGrant({
      subjectAthleteId: " ",
      activatedAt: "2026-10-08T20:00:00Z",
      evidence,
    })).toBeNull();
    expect(buildCandidateProofSprintTrialGrant({
      subjectAthleteId: "athlete-1",
      activatedAt: "not-a-date",
      evidence,
    })).toBeNull();
  });

  it("treats malformed and boundary grant dates as ineffective", () => {
    const date = new Date("2026-10-09T00:00:00.000Z");
    expect(grantIsEffective({ ...freeGrant, startsAt: "garbage" }, date)).toBe(false);
    expect(grantIsEffective({ ...freeGrant, endsAt: "garbage" }, date)).toBe(false);
    expect(grantIsEffective({ ...freeGrant, endsAt: date.toISOString() }, date)).toBe(false);
    expect(grantIsEffective({ ...freeGrant, startsAt: "2026-10-10T00:00:00Z" }, date)).toBe(false);
  });

  it("does not turn candidate access into a partner-app guarantee", () => {
    expect(PROOF_SPRINT_PREMIUM_TRIAL.provisioned).toBe(false);
    expect(PROOF_SPRINT_PREMIUM_TRIAL.partnerApps).toEqual(["vanta", "nil_roster"]);
    expect(PROOF_SPRINT.automaticRenewal).toBe(false);
  });
  it("rejects indefinite, malformed and user-wide Proof Sprint grants", () => {
    const now = new Date("2026-10-09T00:00:00Z");
    const trial: AccessGrant = {
      subjectType: "athlete",
      subjectId: "athlete-A",
      planCode: "proof_sprint_trial",
      status: "active",
      source: "trial",
      startsAt: "2026-10-08T20:00:00.000Z",
      endsAt: "2026-12-07T20:00:00.000Z",
    };
    expect(grantIsEffective(trial, now)).toBe(true);
    expect(grantIsEffective({ ...trial, endsAt: null }, now)).toBe(false);
    expect(grantIsEffective({ ...trial, startsAt: null }, now)).toBe(false);
    expect(grantIsEffective({ ...trial, endsAt: "not-a-date" }, now)).toBe(false);
    expect(grantIsEffective({ ...trial, endsAt: "2027-12-07T20:00:00Z" }, now)).toBe(false);
    expect(grantIsEffective({ ...trial, endsAt: "2026-12-06T20:00:00Z" }, now)).toBe(false);
    expect(grantIsEffective({ ...trial, subjectType: "user" }, now)).toBe(false);
    expect(grantIsEffective({ ...trial, source: "admin_override" }, now)).toBe(false);
    expect(grantIsEffective({ ...trial, status: "revoked" }, now)).toBe(false);
    const sibling = resolveEntitlements({
      grants: [{ ...trial, subjectType: "user", subjectId: "guardian" }],
      now,
    });
    expect(hasEntitlement(sibling, "intelligence.cross_source")).toBe(false);
  });

});
