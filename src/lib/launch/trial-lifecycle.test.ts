import { describe, expect, it } from "vitest";
import {
  computeTrialEndsAt,
  evaluateTrialActivation,
  evaluateTrialExpiry,
  evaluateTrialRevocation,
  sanitizeEvidenceSnapshot,
  trialIdempotencyKey,
  trialIsEffectiveAt,
  type DurableTrialEvidence,
} from "@/lib/launch/trial-lifecycle";

const baseEvidence: DurableTrialEvidence = {
  packageId: "pkg-1",
  athleteId: "athlete-1",
  settledOfflinePayment: true,
  paymentStatus: "paid_offline",
  currentAthleteConsent: true,
  proofSprintCaseAccepted: true,
  verifiedVantaAccountAccess: true,
  verifiedNilRosterAccountAccess: true,
  independentlyReviewedByOperator: true,
  vantaAcknowledgmentId: "ack-vanta",
  nilRosterAcknowledgmentId: "ack-nil",
  vantaExternalAccountId: "vanta-user-1",
  nilRosterExternalAccountId: "nil-user-1",
  partnersReachable: true,
};

describe("durable Proof Sprint trial lifecycle", () => {
  it("computes exclusive 60-day endsAt from activation", () => {
    const start = new Date("2026-10-08T20:00:00.000Z");
    expect(computeTrialEndsAt(start).toISOString()).toBe(
      "2026-12-07T20:00:00.000Z",
    );
  });

  it("activates only with complete partner acknowledgments", () => {
    const activatedAt = new Date("2026-10-08T20:00:00.000Z");
    const transition = evaluateTrialActivation({
      currentStatus: "pending",
      evidence: baseEvidence,
      activatedAt,
      independentlyReviewedByOperator: true,
    });
    expect(transition.to).toBe("active");
    if (transition.to === "active") {
      expect(transition.grant.planCode).toBe("proof_sprint_trial");
      expect(transition.grant.endsAt).toBe("2026-12-07T20:00:00.000Z");
      expect(transition.grant.source).toBe("trial");
    }
  });

  it("moves to awaiting_partner_proof when payment is settled but partners missing", () => {
    const transition = evaluateTrialActivation({
      currentStatus: "pending",
      evidence: {
        ...baseEvidence,
        verifiedVantaAccountAccess: false,
        vantaAcknowledgmentId: null,
      },
      activatedAt: new Date("2026-10-08T20:00:00.000Z"),
      independentlyReviewedByOperator: true,
    });
    expect(transition).toEqual({
      to: "awaiting_partner_proof",
      reason: "missing_partner_proof",
    });
  });

  it("fails closed when partners are unreachable without advertising active", () => {
    const transition = evaluateTrialActivation({
      currentStatus: "pending",
      evidence: { ...baseEvidence, partnersReachable: false },
      activatedAt: new Date("2026-10-08T20:00:00.000Z"),
      independentlyReviewedByOperator: true,
    });
    expect(transition.to).toBe("activation_failed");
    if (transition.to === "activation_failed") {
      expect(transition.failureCode).toBe("PARTNER_UNAVAILABLE");
    }
  });

  it("rejects deposits, comps, and refunds as activation evidence", () => {
    for (const paymentStatus of [
      "deposit_recorded",
      "comped",
      "refunded",
      "not_collected",
    ] as const) {
      const transition = evaluateTrialActivation({
        currentStatus: "pending",
        evidence: {
          ...baseEvidence,
          paymentStatus,
          settledOfflinePayment: false,
        },
        activatedAt: new Date("2026-10-08T20:00:00.000Z"),
        independentlyReviewedByOperator: true,
      });
      expect(transition.to).toBe("activation_failed");
    }
  });

  it("enforces exclusive expiry at T-1ms / T / T+1ms", () => {
    const endsAt = "2026-12-07T20:00:00.000Z";
    const endMs = Date.parse(endsAt);
    expect(
      trialIsEffectiveAt({
        status: "active",
        activatedAt: "2026-10-08T20:00:00.000Z",
        endsAt,
        now: new Date(endMs - 1),
      }),
    ).toBe(true);
    expect(
      trialIsEffectiveAt({
        status: "active",
        activatedAt: "2026-10-08T20:00:00.000Z",
        endsAt,
        now: new Date(endMs),
      }),
    ).toBe(false);
    expect(
      trialIsEffectiveAt({
        status: "active",
        activatedAt: "2026-10-08T20:00:00.000Z",
        endsAt,
        now: new Date(endMs + 1),
      }),
    ).toBe(false);

    expect(
      evaluateTrialExpiry({
        status: "active",
        endsAt,
        now: new Date(endMs - 1),
      }).to,
    ).toBe("unchanged");
    expect(
      evaluateTrialExpiry({
        status: "active",
        endsAt,
        now: new Date(endMs),
      }).to,
    ).toBe("expired");
  });

  it("revokes for refund and consent withdrawal idempotently", () => {
    expect(
      evaluateTrialRevocation({
        status: "active",
        reason: "refund",
      }),
    ).toEqual({ to: "revoked", revokeReason: "refund" });
    expect(
      evaluateTrialRevocation({
        status: "revoked",
        reason: "refund",
      }).to,
    ).toBe("unchanged");
    expect(
      evaluateTrialRevocation({
        status: "active",
        reason: "consent_withdrawn",
      }),
    ).toEqual({ to: "revoked", revokeReason: "consent_withdrawn" });
  });

  it("keeps athlete-scoped idempotency keys and sanitized snapshots", () => {
    expect(trialIdempotencyKey("pkg-1", "athlete-1")).toBe(
      "proof_sprint_trial:pkg-1:athlete-1",
    );
    const snap = sanitizeEvidenceSnapshot(baseEvidence);
    expect(snap.athleteId).toBe("athlete-1");
    expect(JSON.stringify(snap)).not.toMatch(/secret|token|password/i);
  });

  it("does not reopen terminal activations", () => {
    expect(
      evaluateTrialActivation({
        currentStatus: "active",
        evidence: baseEvidence,
        activatedAt: new Date(),
        independentlyReviewedByOperator: true,
      }).to,
    ).toBe("unchanged");
    expect(
      evaluateTrialActivation({
        currentStatus: "revoked",
        evidence: baseEvidence,
        activatedAt: new Date(),
        independentlyReviewedByOperator: true,
      }).to,
    ).toBe("unchanged");
  });
});
