import { describe, expect, it } from "vitest";
import { DEFAULT_PUBLISH_READINESS_THRESHOLD } from "./types";
import {
  evaluatePublicationEligibility,
  PassportPublicationEligibilityError,
} from "./publication-eligibility";
import type { ReadinessBreakdown } from "./types";

const updatedAt = new Date("2026-09-01T12:00:00.000Z");

function readiness(overallScore: number): ReadinessBreakdown {
  return {
    overallScore,
    profileCompleteness: overallScore,
    performanceProof: overallScore,
    contentProof: overallScore,
    recruitingReadiness: overallScore,
    sponsorReadiness: 0,
    reviewReadiness: overallScore,
    missingItems:
      overallScore < 60 ? ["Recruiting targets not set"] : [],
    nextBestActions: [],
  };
}

function passport(overrides: Record<string, unknown> = {}) {
  return {
    id: "passport-1",
    athleteId: "athlete-1",
    status: "pending_review",
    approvalStatus: "approved",
    humanReviewRequired: true,
    readinessScore: 18,
    updatedAt,
    metadata: {},
    ...overrides,
  } as never;
}

describe("evaluatePublicationEligibility", () => {
  it("keeps the publication threshold at 60", () => {
    expect(DEFAULT_PUBLISH_READINESS_THRESHOLD).toBe(60);
    const result = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport(),
      readiness: readiness(59),
      ownedProofCards: [{ id: "c1", athleteId: "athlete-1" }],
    });
    expect(result.threshold).toBe(60);
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("below_threshold");
    expect(result.blockers[0]?.kind).toBe("mandatory");
  });

  it("uses the current score, not the stored score, for the threshold gate", () => {
    const result = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport({ readinessScore: 90 }),
      readiness: readiness(18),
      ownedProofCards: [{ id: "c1", athleteId: "athlete-1" }],
    });
    expect(result.storedScore).toBe(90);
    expect(result.currentScore).toBe(18);
    expect(result.scoreStale).toBe(true);
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("below_threshold");
  });

  it("allows publish when approved, owned proof exists, and current score is 60+", () => {
    const result = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport({ readinessScore: 18 }),
      readiness: readiness(62),
      ownedProofCards: [{ id: "c1", athleteId: "athlete-1" }],
    });
    expect(result.eligible).toBe(true);
    expect(result.reasonCode).toBeNull();
    expect(result.scoreStale).toBe(true);
  });

  it("keeps review status separate from publication eligibility", () => {
    const result = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport({ approvalStatus: "approved", status: "pending_review" }),
      readiness: readiness(18),
      ownedProofCards: [{ id: "c1", athleteId: "athlete-1" }],
    });
    expect(result.approved).toBe(true);
    expect(result.reviewStatus).toBe("approved");
    expect(result.publicationStatus).toBe("pending_review");
    expect(result.eligible).toBe(false);
  });

  it("does not let another athlete's proof satisfy the gate", () => {
    const result = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport(),
      readiness: readiness(80),
      ownedProofCards: [{ id: "c1", athleteId: "someone-else" }],
    });
    expect(result.ownedProofCardCount).toBe(0);
    expect(result.reasonCode).toBe("no_owned_proof_cards");
  });

  it("maps a stale page timestamp to 409", () => {
    const eligibility = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport({ approvalStatus: "approved" }),
      readiness: readiness(80),
      ownedProofCards: [{ id: "c1", athleteId: "athlete-1" }],
      expectedUpdatedAt: "2026-08-01T00:00:00.000Z",
    });
    expect(eligibility.reasonCode).toBe("stale_revision");
    const error = new PassportPublicationEligibilityError(eligibility);
    expect(error.httpStatus).toBe(409);
    expect(error.message).toMatch(/changed after the page loaded/i);
  });

  it("reports share-scope drift without blocking an otherwise eligible publish", () => {
    const result = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport({
        approvalStatus: "approved",
        readinessScore: 80,
        metadata: { reviewScopeStale: true },
      }),
      readiness: readiness(80),
      ownedProofCards: [{ id: "c1", athleteId: "athlete-1" }],
    });
    expect(result.eligible).toBe(true);
    expect(result.shareScopeStale).toBe(true);
    expect(result.shareReviewRequired).toBe(true);
    expect(result.threshold).toBe(60);
  });

  it("flags a published passport with no snapshot as review required", () => {
    const result = evaluatePublicationEligibility({
      athleteId: "athlete-1",
      passport: passport({
        approvalStatus: "approved",
        status: "published",
        readinessScore: 80,
        metadata: {},
      }),
      readiness: readiness(80),
      ownedProofCards: [{ id: "c1", athleteId: "athlete-1" }],
    });
    expect(result.shareReviewRequired).toBe(true);
    expect(result.reasonCode).toBe("already_published");
  });
});
