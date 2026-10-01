import { describe, expect, it } from "vitest";
import type { RecruitingIntakeInput, RecruitingTarget } from "@/lib/recruiting-board/types";
import { evaluateFitMapForBoard } from "./evaluate-for-board";
import { FITMAP_DIMENSIONS } from "./types";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-fitmap-test",
    organizationId: "org-1",
    organizationName: "North Plateau University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Open the coaching staff directory.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "Matches listed FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makeIntake(): RecruitingIntakeInput {
  return {
    athleteId: "athlete-fitmap-test",
    position: "WR",
    gradYear: "2027",
    currentLevel: "high_school",
    desiredLevels: ["college_fcs"],
    statesRegions: ["TX"],
    countryPreference: "US",
    footballType: "tackle",
    urgency: "medium",
    filmLinkOptional: "https://example.com/film",
  };
}

describe("evaluateFitMapForBoard", () => {
  it("returns no evaluations without a usable board", () => {
    expect(evaluateFitMapForBoard({ sessionId: SESSION_ID, targets: [] })).toEqual([]);
    expect(evaluateFitMapForBoard({ sessionId: "not-a-session", targets: [makeTarget()] })).toEqual(
      [],
    );
  });

  it("evaluates shortlist targets without inventing an aggregate score", () => {
    const snapshots = evaluateFitMapForBoard({
      sessionId: SESSION_ID,
      targets: [makeTarget()],
      intake: makeIntake(),
    });
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.factors).toHaveLength(FITMAP_DIMENSIONS.length);
    expect(JSON.stringify(snapshots)).not.toMatch(/fit_score|scoutingGrade|"grade":"A"/);
    const roster = snapshots[0]?.factors.find(
      (item) => item.dimension === "roster_position_opportunity",
    );
    expect(roster?.status).toBe("unknown");
  });
});
