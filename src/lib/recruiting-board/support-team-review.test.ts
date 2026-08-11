import { describe, expect, it } from "vitest";
import {
  SUPPORT_TEAM_FAMILY_CHECKLIST,
  SUPPORT_TEAM_REVIEW_DISCLAIMER,
  buildSupportTeamReview,
  toPublicReviewText,
} from "./support-team-review";
import type { AthleteFacingWeeklyPackage, RecruitingTarget } from "./types";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-support",
    organizationId: "org-1",
    organizationName: "Support Review University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Confirm the staff directory.",
    warnings: "Double-check conference page",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "Matches FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makePackage(
  overrides: Partial<AthleteFacingWeeklyPackage> = {},
): AthleteFacingWeeklyPackage {
  return {
    parsedAt: new Date().toISOString(),
    best25Targets: [makeTarget()],
    additional75Targets: [],
    outreachDrafts: [],
    missingProof: [
      {
        athleteId: "athlete-support",
        proofItem: "film highlight",
        priority: "High",
        notes: "",
      },
    ],
    pathwaySummary: {
      athleteId: "athlete-support",
      best25Count: 1,
      additional75Count: 0,
      fallbackCount: 0,
      nearbyCount: 1,
      remoteCount: 0,
      internationalCount: 0,
      flagAlternatives: 0,
      tackleAlternatives: 1,
      collegeAlternatives: 1,
      proofGaps: "Public film link",
      summary: "Focus on nearby FCS programs this week.",
    },
    ...overrides,
  };
}

describe("toPublicReviewText", () => {
  it("excludes private contact patterns", () => {
    expect(toPublicReviewText("Call parent at 555-123-4567")).toBe(
      "Private details removed from this review.",
    );
    expect(toPublicReviewText("email me at athlete@example.com")).toBe(
      "Private details removed from this review.",
    );
  });

  it("keeps unknown/empty as Not listed", () => {
    expect(toPublicReviewText("")).toBe("Not listed");
    expect(toPublicReviewText(undefined)).toBe("Not listed");
  });
});

describe("buildSupportTeamReview", () => {
  it("handles no shortlist safely", () => {
    const model = buildSupportTeamReview({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({
        best25Targets: [
          makeTarget({ contactPriority: "do_not_use", organizationName: "Blocked U" }),
        ],
      }),
      verifications: [],
      verificationProgress: { total: 1, verified: 0, allVerified: false },
    });
    expect(model.shortlist).toEqual([]);
    expect(model.emptyShortlistMessage).toMatch(/No College Fit Shortlist/i);
    expect(model.nextAction.title.length).toBeGreaterThan(0);
  });

  it("builds a partial shortlist with reasons, evidence, unknowns, and warnings", () => {
    const target = makeTarget();
    const model = buildSupportTeamReview({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({ best25Targets: [target] }),
      verifications: [
        {
          targetId: target.id,
          sourceUrl: target.bestContactUrl,
          verifiedAt: "2026-07-13T12:00:00.000Z",
        },
      ],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      targetStatusProgress: {
        total: 1,
        verified: 1,
        draftReady: 0,
        contactedManually: 0,
        followUpNeeded: 0,
        needsReview: 0,
      },
    });
    expect(model.shortlist).toHaveLength(1);
    expect(model.shortlist[0]?.whyItAppears.length).toBeGreaterThan(0);
    expect(model.shortlist[0]?.confirmedEvidence.length).toBeGreaterThan(0);
    expect(model.shortlist[0]?.unknowns.length).toBeGreaterThan(0);
    expect(model.shortlist[0]?.warnings.some((w) => /conference|Double-check/i.test(w))).toBe(
      true,
    );
    expect(model.proofGaps.some((gap) => /film/i.test(gap))).toBe(true);
    expect(model.weeklyPlanLines.length).toBeGreaterThan(0);
    expect(model.emptyShortlistMessage).toBeNull();
  });

  it("prefers intake goals/levels/regions when provided and sanitizes them", () => {
    const model = buildSupportTeamReview({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage(),
      verifications: [
        {
          targetId: "org-1-1",
          sourceUrl: "https://example.edu/football",
          verifiedAt: "2026-07-13T12:00:00.000Z",
        },
      ],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
      intake: {
        desiredLevels: ["college_fcs", "college_d2"],
        statesRegions: ["TX", "OK"],
        notes: "Want a slot WR path with academic balance",
      },
    });
    expect(model.desiredLevel).toMatch(/FCS|Division II/i);
    expect(model.preferredRegion).toContain("TX");
    expect(model.athleteGoals).toMatch(/slot WR/i);
  });

  it("surfaces unknown values instead of inventing facts", () => {
    const model = buildSupportTeamReview({
      sessionId: "sess-1",
      status: "completed",
      package: makePackage({
        pathwaySummary: null,
        best25Targets: [
          makeTarget({
            opportunityLevel: "",
            fitReason: "",
            whyRecommended: "",
            whyThisTarget: "",
            expansionTier: "",
            warnings: "",
          }),
        ],
        missingProof: [],
      }),
      verifications: [
        {
          targetId: "org-1-1",
          sourceUrl: "https://example.edu/football",
          verifiedAt: "2026-07-13T12:00:00.000Z",
        },
      ],
      verificationProgress: { total: 1, verified: 1, allVerified: true },
    });
    expect(model.athleteGoals).toBe("Not listed");
    expect(model.shortlist[0]?.unknowns.length).toBeGreaterThan(0);
  });

  it("includes family checklist and contact-list disclaimer", () => {
    expect(SUPPORT_TEAM_FAMILY_CHECKLIST).toHaveLength(10);
    expect(SUPPORT_TEAM_FAMILY_CHECKLIST).toContain("Athlete genuinely wants the school");
    expect(SUPPORT_TEAM_REVIEW_DISCLAIMER).toMatch(/not an offer list/i);
    const model = buildSupportTeamReview({
      sessionId: null,
    });
    expect(model.familyChecklist).toEqual([...SUPPORT_TEAM_FAMILY_CHECKLIST]);
    expect(model.disclaimer).toBe(SUPPORT_TEAM_REVIEW_DISCLAIMER);
  });
});
