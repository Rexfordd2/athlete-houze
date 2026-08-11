import { describe, expect, it } from "vitest";
import {
  getTargetWarningGuidance,
  RECRUITING_GUIDANCE,
  recruitingGuidanceIsSafe,
  WARNING_GUIDANCE,
} from "./recruiting-guidance";
import { mapCsvRowToTarget } from "./safety-gates";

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
  target_rank: "1",
  pathway_type: "tackle",
  is_fallback: "false",
  why_this_target: "",
  expansion_tier: "nearby_fit",
  fit_reason: "Nearby region match",
  why_recommended: "Strong match",
  risk_warning: "",
};

describe("recruiting guidance copy", () => {
  it("includes page guidance for intake, build, board, drafts, and plan", () => {
    expect(RECRUITING_GUIDANCE.intake).toMatch(/coach is helping you/i);
    expect(RECRUITING_GUIDANCE.buildProgress).toMatch(/building a board/i);
    expect(RECRUITING_GUIDANCE.board).toMatch(/Top 5/i);
    expect(RECRUITING_GUIDANCE.drafts).toMatch(/personal/i);
    expect(RECRUITING_GUIDANCE.plan).toMatch(/small steps/i);
  });

  it("uses calm warning labels", () => {
    expect(WARNING_GUIDANCE.needsReview.label).toBe("Needs review");
    expect(WARNING_GUIDANCE.verifyBeforeUsing.label).toBe("Verify before using");
    expect(WARNING_GUIDANCE.mightBeOutdated.label).toBe("Might be outdated");
    expect(WARNING_GUIDANCE.fallbackPathOnly.label).toBe("Fallback path only");
  });

  it("maps target flags to calm warning guidance", () => {
    const fallback = mapCsvRowToTarget({
      ...baseTargetRow,
      is_fallback: "true",
      verification_status: "fallback_only",
      contact_priority: "fallback",
    })!;
    const stale = mapCsvRowToTarget({
      ...baseTargetRow,
      organization_id: "org-stale",
      verification_status: "needs_recheck",
      recheck_after: "2020-01-01T00:00:00Z",
    })!;

    const fallbackGuidance = getTargetWarningGuidance(fallback);
    expect(fallbackGuidance.some((item) => item.label === "Fallback path only")).toBe(true);

    const staleGuidance = getTargetWarningGuidance(stale);
    expect(staleGuidance.some((item) => item.label === "Might be outdated")).toBe(true);
  });

  it("avoids guarantee language in public guidance copy", () => {
    expect(recruitingGuidanceIsSafe()).toBe(true);
  });
});
