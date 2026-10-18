import { describe, expect, it } from "vitest";
import { assessCrossAppEvent, type CrossAppEventInput } from "./cross-app-event";

const NOW = Date.parse("2026-10-18T12:00:00.000Z");
const ATHLETE = "cccccccc-dddd-4eee-8fff-000000000001";

function event(overrides: Partial<CrossAppEventInput> = {}): CrossAppEventInput {
  return {
    source: "gamespeed",
    trustedOrigin: true,
    athleteId: ATHLETE,
    sport: "basketball",
    activity: "practice",
    sourceEventId: "evt-10000001",
    occurredAt: "2026-10-18T11:00:00.000Z",
    idempotencyKey: "idem-10000001",
    evidenceClass: "practice_round",
    confidence: 0.8,
    consentGranted: true,
    scope: "athlete_private",
    sourceVersion: "gamespeed-1",
    ...overrides,
  };
}

describe("cross-app event contract", () => {
  it("accepts a GameSpeed practice round without marking it connected or verified merit", () => {
    const accepted = assessCrossAppEvent(event(), NOW);
    expect(accepted.accepted).toBe(true);
    expect(accepted.connected).toBe(false);
    expect(
      assessCrossAppEvent(event({ reviewStatus: "verified_merit" }), NOW).code,
    ).toBe("practice_not_merit");
  });

  it("requires Vanta review status and rejects a blended athleticism score", () => {
    expect(assessCrossAppEvent(event({
      source: "vanta",
      evidenceClass: "movement_assessment",
      sourceVersion: "vanta-1",
    }), NOW).code).toBe("review_status_required");
    const accepted = assessCrossAppEvent(event({
      source: "vanta",
      evidenceClass: "movement_assessment",
      reviewStatus: "coach_reviewed",
      confidence: 0.62,
      sourceVersion: "vanta-1",
    }), NOW);
    expect(accepted.accepted).toBe(true);
    expect(accepted.connected).toBe(false);
    expect(
      assessCrossAppEvent(event({
        source: "vanta",
        evidenceClass: "movement_assessment",
        reviewStatus: "coach_reviewed",
        sourceVersion: "vanta-1",
        payload: { blendedAthleticismScore: 88 },
      }), NOW).code,
    ).toBe("merit_claim_rejected");
  });

  it("accepts a consented NIL opportunity without an income promise", () => {
    const accepted = assessCrossAppEvent(event({
      source: "nil_roster",
      evidenceClass: "nil_opportunity",
      sourceVersion: "nil-roster-2",
    }), NOW);
    expect(accepted.accepted).toBe(true);
    expect(accepted.connected).toBe(false);
    expect(
      assessCrossAppEvent(event({
        source: "nil_roster",
        evidenceClass: "nil_opportunity",
        sourceVersion: "nil-roster-2",
        payload: { guaranteedIncome: true },
      }), NOW).code,
    ).toBe("merit_claim_rejected");
  });

  it("keeps Secrets completion-only and rejects health details", () => {
    const accepted = assessCrossAppEvent(event({
      source: "secrets_to_athleticism",
      evidenceClass: "learning_completion",
      sourceVersion: "secrets-0",
    }), NOW);
    expect(accepted.code).toBe("completion_only");
    expect(accepted.connected).toBe(false);
    expect(
      assessCrossAppEvent(event({
        source: "secrets_to_athleticism",
        evidenceClass: "learning_completion",
        sourceVersion: "secrets-0",
        payload: { injuryStatus: "cleared" },
      }), NOW).code,
    ).toBe("health_restricted");
  });

  it("leaves NIL Base planned", () => {
    expect(assessCrossAppEvent(event({ source: "nil_base" }), NOW).code).toBe("planned");
  });

  it("rejects email pairing, replay, and an untrusted origin", () => {
    expect(assessCrossAppEvent(event({ email: "athlete@example.com" }), NOW).code).toBe(
      "email_pairing_rejected",
    );
    expect(
      assessCrossAppEvent(event({ seenIdempotencyKeys: ["idem-10000001"] }), NOW).code,
    ).toBe("replayed");
    expect(
      assessCrossAppEvent(event({ trustedOrigin: false, signaturePresent: false }), NOW).code,
    ).toBe("untrusted_origin");
  });
});
