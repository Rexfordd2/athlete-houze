import { describe, expect, it } from "vitest";
import {
  FAMILY_VERIFY_CHECKLIST,
  SCHOOL_COMPARISON_DISCLAIMER,
  SCHOOL_COMPARISON_MAX,
  buildSchoolComparison,
  buildSchoolComparisonRow,
  listComparableTargets,
  sanitizeComparisonSelectionIds,
  toggleComparisonSelection,
} from "./school-comparison";
import type { RecruitingTarget } from "./types";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-compare",
    organizationId: "org-1",
    organizationName: "Compare U",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Confirm the staff page.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway for WR",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "Matches FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

describe("school comparison selection sanitization", () => {
  it("excludes do-not-use and empty names from comparable targets", () => {
    const safe = listComparableTargets([
      makeTarget(),
      makeTarget({
        id: "bad-1",
        contactPriority: "do_not_use",
        organizationName: "Blocked",
      }),
      makeTarget({ id: "empty-1", organizationName: "   " }),
    ]);
    expect(safe.map((t) => t.id)).toEqual(["org-1-1"]);
  });

  it("removes stale invalid IDs and caps at three", () => {
    const safe = [
      makeTarget({ id: "a" }),
      makeTarget({ id: "b", organizationId: "2", targetRank: 2 }),
      makeTarget({ id: "c", organizationId: "3", targetRank: 3 }),
      makeTarget({ id: "d", organizationId: "4", targetRank: 4 }),
    ];
    expect(
      sanitizeComparisonSelectionIds(["a", "gone", "b", "a", "c", "d"], safe),
    ).toEqual(["a", "b", "c"]);
    expect(SCHOOL_COMPARISON_MAX).toBe(3);
  });

  it("toggles selection without exceeding max", () => {
    const safe = [
      makeTarget({ id: "a" }),
      makeTarget({ id: "b", organizationId: "2", targetRank: 2 }),
      makeTarget({ id: "c", organizationId: "3", targetRank: 3 }),
      makeTarget({ id: "d", organizationId: "4", targetRank: 4 }),
    ];
    let selected = toggleComparisonSelection([], "a", safe);
    selected = toggleComparisonSelection(selected, "b", safe);
    selected = toggleComparisonSelection(selected, "c", safe);
    expect(selected).toEqual(["a", "b", "c"]);
    expect(toggleComparisonSelection(selected, "d", safe)).toEqual(["a", "b", "c"]);
    expect(toggleComparisonSelection(selected, "b", safe)).toEqual(["a", "c"]);
  });
});

describe("school comparison cell derivation", () => {
  it("keeps unknowns when evidence is missing", () => {
    const sparse = makeTarget({
      opportunityLevel: "",
      fitReason: "",
      whyRecommended: "",
      whyThisTarget: "",
      pathwayType: "",
      expansionTier: "",
      bestContactPathType: "",
      bestContactUrl: "https://example.edu/ok",
      nextAction: "",
    });
    const row = buildSchoolComparisonRow(sparse, { intake: { position: "WR" } });
    expect(row.cells.competitionLevel.value).toBe("Unknown");
    expect(row.cells.stateOrRegion.value).toBe("Unknown");
    expect(row.cells.academicInformationAvailable.value).toBe("Unknown");
    expect(row.cells.supportedSchemeEvidence.value).toBe("Unknown");
    expect(row.cells.athleteNotes.value).toBe("Unknown");
  });

  it("marks confirmed competition level and nearby distance from stored fields", () => {
    const row = buildSchoolComparisonRow(makeTarget());
    expect(row.cells.competitionLevel.value).toBe("Confirmed");
    expect(row.cells.distanceFit.value).toBe("Confirmed");
    expect(row.cells.competitionLevel.detail).toMatch(/FCS/i);
  });

  it("never invents scholarship or admission predictions", () => {
    const row = buildSchoolComparisonRow(makeTarget());
    const blob = JSON.stringify(row);
    expect(blob.toLowerCase()).not.toMatch(/scholarship chance|likely admit|coach will/);
    expect(SCHOOL_COMPARISON_DISCLAIMER).toMatch(/does not estimate scholarships/i);
  });

  it("warns on stale verification and fallback contact paths", () => {
    const stale = makeTarget({
      reviewFlags: ["stale"],
      verificationStatus: "needs_recheck",
    });
    expect(buildSchoolComparisonRow(stale).cells.sourceVerification.value).toBe(
      "Warning",
    );

    const fallback = makeTarget({
      isFallback: true,
      reviewFlags: ["fallback_only"],
      contactPriority: "fallback",
    });
    expect(buildSchoolComparisonRow(fallback).cells.contactPathQuality.value).toBe(
      "Warning",
    );
  });

  it("builds only selected safe rows and supports athlete notes when present", () => {
    const a = makeTarget({ id: "a", organizationName: "Alpha State" });
    const b = makeTarget({
      id: "b",
      organizationId: "org-2",
      organizationName: "Beta College",
      targetRank: 2,
    });
    const rows = buildSchoolComparison(["b", "missing", "a"], [a, b], {
      verifications: [
        {
          targetId: "b",
          sourceUrl: "https://example.edu/football",
          verifiedAt: "2026-07-13T00:00:00.000Z",
        },
      ],
      intake: {
        position: "WR",
        notes: "Excited about Beta College and slot opportunities",
      },
    });
    expect(rows.map((r) => r.targetId)).toEqual(["b", "a"]);
    expect(rows[0]?.cells.sourceVerification.value).toBe("Confirmed");
    expect(rows[0]?.cells.athleteNotes.value).toBe("Confirmed");
    expect(rows[1]?.cells.athleteNotes.value).toBe("Possible");
  });

  it("exposes the family verification checklist", () => {
    expect(FAMILY_VERIFY_CHECKLIST).toContain("Official athletics page");
    expect(FAMILY_VERIFY_CHECKLIST).toContain("Official financial aid");
    expect(FAMILY_VERIFY_CHECKLIST).toHaveLength(11);
  });
});
