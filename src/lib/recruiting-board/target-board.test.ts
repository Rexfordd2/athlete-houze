import { describe, expect, it } from "vitest";
import { mapCsvRowToTarget } from "./safety-gates";
import {
  buildWhyMayFit,
  filterBoardTargets,
  formatTargetLevel,
  formatTargetRegion,
  getTargetFitBadge,
  getTargetVerificationBadge,
  isExcludedFromTopVerify,
  isFallbackOnlyTarget,
  selectTop5ToVerify,
  sortBoardTargets,
} from "./target-board";

const baseTargetRow = {
  athlete_id: "web-athlete-1",
  organization_id: "org-test",
  organization_name: "Test University",
  opportunity_level: "college_fcs",
  best_contact_path_type: "staff_directory",
  best_contact_url: "https://example.edu/football/staff",
  best_email: "coach@example.edu",
  verification_status: "verified_current",
  contact_priority: "primary",
  recheck_after: "2099-01-01T00:00:00Z",
  next_action: "Review page",
  warnings: "",
  missing_proof: "",
  target_tier: "best_25",
  target_rank: "3",
  pathway_type: "tackle",
  is_fallback: "false",
  why_this_target: "",
  expansion_tier: "nearby_fit",
  fit_reason: "Nearby region match for college_fcs",
  why_recommended: "Strong match for your level and region",
  risk_warning: "",
};

describe("target board view", () => {
  it("formats levels in plain English", () => {
    expect(formatTargetLevel("college_fcs")).toBe("Division I (FCS)");
    expect(formatTargetLevel("NFL")).toBe("Professional (NFL)");
  });

  it("builds fit explanations from parsed fields when available", () => {
    const target = mapCsvRowToTarget(baseTargetRow)!;
    expect(buildWhyMayFit(target)).toBe("Strong match for your level and region");
    expect(getTargetFitBadge(target).label).toBe("Strong fit");
    expect(formatTargetRegion(target)).toBe("Near your region");
  });

  it("falls back to safe generic fit copy when detailed fields are missing", () => {
    const target = mapCsvRowToTarget({
      ...baseTargetRow,
      why_recommended: "",
      fit_reason: "",
      why_this_target: "",
      expansion_tier: "national_fit",
      pathway_type: "tackle",
    })!;

    const explanation = buildWhyMayFit(target);
    expect(explanation).toContain("Division I (FCS)");
    expect(explanation).toContain("tackle football");
  });

  it("filters and sorts board targets", () => {
    const primary = mapCsvRowToTarget({ ...baseTargetRow, target_rank: "1" })!;
    const fallback = mapCsvRowToTarget({
      ...baseTargetRow,
      organization_id: "org-fallback",
      target_rank: "2",
      is_fallback: "true",
      verification_status: "fallback_only",
      contact_priority: "fallback",
      why_recommended: "Fallback path",
    })!;

    const items = [
      { target: primary, verified: false, sourceOpened: false },
      { target: fallback, verified: true, sourceOpened: true },
    ];

    const verifiedOnly = filterBoardTargets(items, "verified", "all", "all");
    expect(verifiedOnly).toHaveLength(1);
    expect(verifiedOnly[0]?.target.id).toBe(fallback.id);

    const byWarnings = sortBoardTargets(items, "warnings");
    expect(byWarnings[0]?.target.id).toBe(fallback.id);
    expect(getTargetFitBadge(fallback).label).toBe("Fallback path only");
  });

  it("derives verification badges for athlete review states", () => {
    const target = mapCsvRowToTarget(baseTargetRow)!;
    expect(getTargetVerificationBadge(target, false, false)).toBe("unverified");
    expect(getTargetVerificationBadge(target, false, true)).toBe("source_opened");
    expect(getTargetVerificationBadge(target, true, true)).toBe("verified");

    const stale = mapCsvRowToTarget({
      ...baseTargetRow,
      verification_status: "needs_recheck",
      recheck_after: "2020-01-01T00:00:00Z",
    })!;
    expect(getTargetVerificationBadge(stale, true, true)).toBe("needs_review");
  });
});

function makeTarget(
  overrides: Partial<Record<keyof typeof baseTargetRow, string>> = {},
) {
  return mapCsvRowToTarget({ ...baseTargetRow, ...overrides })!;
}

describe("selectTop5ToVerify", () => {
  it("excludes do-not-use and stale targets", () => {
    const clean = makeTarget({ organization_id: "org-clean", target_rank: "1" });
    const doNotUse = makeTarget({
      organization_id: "org-dnu",
      target_rank: "2",
      contact_priority: "do_not_use",
      verification_status: "do_not_use",
    });
    const stale = makeTarget({
      organization_id: "org-stale",
      target_rank: "3",
      verification_status: "needs_recheck",
      recheck_after: "2020-01-01T00:00:00Z",
    });

    const selected = selectTop5ToVerify([doNotUse, stale, clean]);
    expect(selected).toHaveLength(1);
    expect(selected[0]?.id).toBe(clean.id);
    expect(isExcludedFromTopVerify(doNotUse)).toBe(true);
    expect(isExcludedFromTopVerify(stale)).toBe(true);
  });

  it("deprioritizes fallback-only targets until cleaner targets are exhausted", () => {
    const targets = [
      makeTarget({ organization_id: "org-fallback-1", target_rank: "1", is_fallback: "true", verification_status: "fallback_only", contact_priority: "fallback" }),
      makeTarget({ organization_id: "org-fallback-2", target_rank: "2", is_fallback: "true", verification_status: "fallback_only", contact_priority: "fallback" }),
      makeTarget({ organization_id: "org-clean-1", target_rank: "3" }),
      makeTarget({ organization_id: "org-clean-2", target_rank: "4" }),
      makeTarget({ organization_id: "org-clean-3", target_rank: "5" }),
      makeTarget({ organization_id: "org-clean-4", target_rank: "6" }),
      makeTarget({ organization_id: "org-clean-5", target_rank: "7" }),
      makeTarget({ organization_id: "org-clean-6", target_rank: "8" }),
    ];

    const selected = selectTop5ToVerify(targets);
    expect(selected).toHaveLength(5);
    expect(selected.every((target) => !isFallbackOnlyTarget(target))).toBe(true);

    const onlyFallback = targets.filter((target) => isFallbackOnlyTarget(target));
    const selectedFromFallback = selectTop5ToVerify(onlyFallback);
    expect(selectedFromFallback).toHaveLength(2);
    expect(selectedFromFallback.every((target) => isFallbackOnlyTarget(target))).toBe(true);
  });

  it("prefers best_25 tier, source URLs, and fewer warnings while preserving rank ties", () => {
    const withWarnings = makeTarget({
      organization_id: "org-warn",
      target_rank: "6",
      warnings: "Needs extra review",
    });
    const cleaner = makeTarget({
      organization_id: "org-clean",
      target_rank: "7",
    });
    const additionalTier = makeTarget({
      organization_id: "org-additional",
      target_rank: "1",
      target_tier: "additional",
    });
    const noUrl = makeTarget({
      organization_id: "org-no-url",
      target_rank: "8",
    });
    noUrl.bestContactUrl = "";

    const cleanPool = Array.from({ length: 5 }, (_, index) =>
      makeTarget({
        organization_id: `org-pool-${index + 1}`,
        target_rank: String(index + 1),
      }),
    );

    const ranked = selectTop5ToVerify([...cleanPool, withWarnings, cleaner, additionalTier, noUrl]);

    expect(ranked).toHaveLength(5);
    expect(ranked.every((target) => target.targetTier === "best_25")).toBe(true);
    expect(ranked.map((target) => target.targetRank)).toEqual([1, 2, 3, 4, 5]);
    expect(ranked.some((target) => target.id === noUrl.id)).toBe(false);
    expect(ranked.some((target) => target.id === additionalTier.id)).toBe(false);
    expect(ranked.some((target) => target.id === withWarnings.id)).toBe(false);
    expect(ranked.some((target) => target.id === cleaner.id)).toBe(false);
  });

  it("prefers targets with fewer warnings when tiers and URLs match", () => {
    const moreWarnings = makeTarget({
      organization_id: "org-more",
      target_rank: "1",
      warnings: "Needs extra review",
    });
    const fewerWarnings = makeTarget({
      organization_id: "org-less",
      target_rank: "2",
    });

    const selected = selectTop5ToVerify([moreWarnings, fewerWarnings]);
    expect(selected.map((target) => target.id)).toEqual([fewerWarnings.id, moreWarnings.id]);
  });

  it("returns at most five targets in original-rank order when safety is equal", () => {
    const targets = Array.from({ length: 8 }, (_, index) =>
      makeTarget({
        organization_id: `org-${index + 1}`,
        target_rank: String(index + 1),
      }),
    );

    const selected = selectTop5ToVerify(targets);
    expect(selected).toHaveLength(5);
    expect(selected.map((target) => target.targetRank)).toEqual([1, 2, 3, 4, 5]);
  });
});
