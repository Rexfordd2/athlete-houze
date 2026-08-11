import { describe, expect, it } from "vitest";
import {
  ATHLETE_PIPELINE_STAGES,
  ATHLETE_PIPELINE_STAGE_LABELS,
  buildSchoolPipelineSummary,
  mapWorkflowStatusToPipelineStage,
} from "./pipeline-stages";
import type { RecruitingTarget, TargetStatusMap } from "./types";

function target(id: string): RecruitingTarget {
  return {
    id,
    athleteId: "a1",
    organizationId: id,
    organizationName: `School ${id}`,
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

describe("pipeline-stages display map", () => {
  it("exposes eight athlete CRM lanes", () => {
    expect(ATHLETE_PIPELINE_STAGES).toHaveLength(8);
    expect(ATHLETE_PIPELINE_STAGE_LABELS.researching).toBe("Researching");
    expect(ATHLETE_PIPELINE_STAGE_LABELS.closed_or_not_a_fit).toBe("Closed or Not a Fit");
  });

  it("maps workflow statuses without changing engine enums", () => {
    expect(mapWorkflowStatusToPipelineStage("new")).toBe("researching");
    expect(mapWorkflowStatusToPipelineStage("needs_review", { hasProofGaps: true })).toBe(
      "build_first",
    );
    expect(mapWorkflowStatusToPipelineStage("draft_ready")).toBe("ready_to_contact");
    expect(mapWorkflowStatusToPipelineStage("contacted_manually")).toBe("contacted");
    expect(mapWorkflowStatusToPipelineStage("replied")).toBe("replied");
    expect(mapWorkflowStatusToPipelineStage("follow_up_needed")).toBe("strong_interest");
    expect(mapWorkflowStatusToPipelineStage("not_a_fit")).toBe("closed_or_not_a_fit");
    expect(
      mapWorkflowStatusToPipelineStage("replied", { outcomeTag: "camp_or_visit" }),
    ).toBe("camp_or_visit");
  });

  it("builds lane counts", () => {
    const statuses: TargetStatusMap = {
      a: { targetId: "a", status: "new", updatedAt: "2026-07-14T00:00:00.000Z" },
      b: {
        targetId: "b",
        status: "contacted_manually",
        updatedAt: "2026-07-14T00:00:00.000Z",
      },
    };
    const summary = buildSchoolPipelineSummary({
      targets: [target("a"), target("b")],
      statuses,
    });
    expect(summary.total).toBe(2);
    expect(summary.lanes.find((l) => l.stage === "researching")?.count).toBe(1);
    expect(summary.lanes.find((l) => l.stage === "contacted")?.count).toBe(1);
  });
});
