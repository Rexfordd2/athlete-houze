import { describe, expect, it } from "vitest";
import {
  ZERO_DRAFT_HEADLINE,
  buildZeroDraftEmptyStateModel,
  buildZeroDraftTargetActions,
} from "./zero-draft-empty-state";
import type { RecruitingTarget } from "./types";

function makeTarget(
  overrides: Partial<RecruitingTarget> & { bestContactPathType: string },
): RecruitingTarget {
  return {
    id: overrides.id ?? "t1",
    athleteId: "a1",
    organizationId: "o1",
    organizationName: overrides.organizationName ?? "Alpha State",
    opportunityLevel: overrides.opportunityLevel ?? "college_d2",
    bestContactPathType: overrides.bestContactPathType,
    bestContactUrl: overrides.bestContactUrl ?? "https://alpha.edu/staff",
    verificationStatus: "verified_current",
    contactPriority: "high",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: overrides.targetRank ?? 1,
    pathwayType: "",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "",
    fitReason: overrides.fitReason ?? "Strong fit in TX region",
    whyRecommended: "",
    riskWarning: "",
    reviewFlags: [],
  };
}

describe("zero-draft empty state", () => {
  it("returns null for drafts_available", () => {
    expect(
      buildZeroDraftEmptyStateModel({
        state: "drafts_available",
        counts: {
          bestTargetCount: 25,
          draftCount: 3,
          questionnaireCount: 0,
          staffDirectoryCount: 3,
          officialProgramPathCount: 0,
          enrichmentPendingCount: 0,
        },
        bestTargets: [],
      }),
    ).toBeNull();
  });

  it("builds staff-directory empty state with required headline and safety lines", () => {
    const model = buildZeroDraftEmptyStateModel({
      state: "staff_directory_available",
      counts: {
        bestTargetCount: 25,
        draftCount: 0,
        questionnaireCount: 0,
        staffDirectoryCount: 12,
        officialProgramPathCount: 0,
        enrichmentPendingCount: 13,
      },
      bestTargets: [
        makeTarget({
          bestContactPathType: "staff_directory",
          organizationName: "Alpha State",
        }),
      ],
    });
    expect(model).not.toBeNull();
    expect(model!.headline).toBe(ZERO_DRAFT_HEADLINE);
    expect(ZERO_DRAFT_HEADLINE).toMatch(/no verified recruiting contact was eligible/i);
    expect(ZERO_DRAFT_HEADLINE).not.toMatch(/still being prepared/i);
    expect(model!.body).toMatch(/staff directories/i);
    expect(model!.counts.draftCount).toBe(0);
    expect(model!.counts.bestTargetCount).toBe(25);
    expect(model!.safetyLines.join(" ")).toMatch(/did not invent/i);
    expect(model!.safetyLines.join(" ")).toMatch(/No recruiting message was sent/i);
    expect(model!.safetyLines.join(" ")).toMatch(/only after a verified recruiting contact is eligible/i);
    expect(model!.safetyLines.join(" ")).not.toMatch(/when they become available/i);
    expect(model!.showStaffDirectoryCta).toBe(true);
    expect(model!.targetActions[0]?.actionLabel).toMatch(/staff directory/i);
    expect(model!.targetActions[0]?.destinationUrl).toContain("https://");
  });

  it("never invents contacts in target actions", () => {
    const actions = buildZeroDraftTargetActions([
      makeTarget({
        bestContactPathType: "needs_enrichment",
        bestContactUrl: "",
        organizationName: "Beta College",
      }),
    ]);
    expect(actions[0]?.destinationUrl).toBeNull();
    expect(actions[0]?.actionLabel).toMatch(/Await verified/i);
  });

  it("caps target actions at five", () => {
    const targets = Array.from({ length: 8 }, (_, i) =>
      makeTarget({
        id: `t${i}`,
        targetRank: i + 1,
        bestContactPathType: "staff_directory",
        bestContactUrl: `https://example.edu/staff/${i}`,
        organizationName: `School ${i}`,
      }),
    );
    expect(buildZeroDraftTargetActions(targets)).toHaveLength(5);
  });
});
