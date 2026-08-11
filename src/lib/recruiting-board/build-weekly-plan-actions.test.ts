import { describe, expect, it } from "vitest";
import {
  MAX_WEEKLY_PRIMARY_ACTIONS,
  buildWeeklyPlanActions,
} from "./build-weekly-plan-actions";
import { decideRecruitingNextAction } from "./decide-recruiting-next-action";
import type { AthleteFacingWeeklyPackage, RecruitingTarget } from "./types";
import { createDefaultWeeklyTracker } from "./weekly-tracker";

function makeTarget(): RecruitingTarget {
  return {
    id: "t1",
    athleteId: "a1",
    organizationId: "o1",
    organizationName: "Plan U",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "nearby_fit",
    fitReason: "",
    whyRecommended: "",
    riskWarning: "",
    reviewFlags: [],
  };
}

function makePackage(): AthleteFacingWeeklyPackage {
  return {
    parsedAt: new Date().toISOString(),
    best25Targets: [makeTarget()],
    additional75Targets: [],
    outreachDrafts: [],
        missingProof: [
          {
            athleteId: "a1",
            proofItem: "Full game film",
            priority: "high",
            notes: "Needed for outreach",
          },
        ],
    pathwaySummary: null,
  };
}

describe("buildWeeklyPlanActions", () => {
  it("caps primary actions at three and includes structured fields", () => {
    const primaryAction = decideRecruitingNextAction({ sessionId: null });
    const result = buildWeeklyPlanActions({
      sessionId: "s1",
      primaryAction,
      package: makePackage(),
      weeklyTracker: createDefaultWeeklyTracker(),
      journeyDomainLabel: "Film & Proof",
      now: new Date("2026-07-14T12:00:00.000Z"),
    });

    expect(result.primary.length).toBeLessThanOrEqual(MAX_WEEKLY_PRIMARY_ACTIONS);
    expect(result.primary.length).toBe(MAX_WEEKLY_PRIMARY_ACTIONS);
    for (const action of result.primary) {
      expect(action.owner).toBeTruthy();
      expect(action.reason.length).toBeGreaterThan(0);
      expect(action.evidenceRequired.length).toBeGreaterThan(0);
      expect(typeof action.completed).toBe("boolean");
    }
    expect(result.secondary.length).toBeGreaterThan(0);
  });
});
