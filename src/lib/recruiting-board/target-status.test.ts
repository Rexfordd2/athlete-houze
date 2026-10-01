import { describe, expect, it } from "vitest";
import { mapCsvRowToTarget } from "./safety-gates";
import {
  computeTargetStatusProgress,
  getDefaultTargetStatus,
  isDraftCopyHiddenForTarget,
  normalizeTargetStatuses,
  validateTargetStatusChange,
} from "./target-status";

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

describe("target workflow status", () => {
  it("defaults stale and fallback targets to needs review", () => {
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

    expect(getDefaultTargetStatus(fallback)).toBe("needs_review");
    expect(getDefaultTargetStatus(stale)).toBe("needs_review");
  });

  it("defaults do-not-use contacts to do not use", () => {
    const target = mapCsvRowToTarget({
      ...baseTargetRow,
      contact_priority: "do_not_use",
      verification_status: "do_not_use",
    })!;
    expect(getDefaultTargetStatus(target)).toBe("do_not_use");
  });

  it("blocks draft ready until source is verified", () => {
    expect(validateTargetStatusChange("draft_ready", false).ok).toBe(false);
    expect(validateTargetStatusChange("draft_ready", true).ok).toBe(true);
    expect(validateTargetStatusChange("contacted_manually", false).ok).toBe(true);
  });

  it("hides draft copy for do-not-use targets", () => {
    const target = mapCsvRowToTarget(baseTargetRow)!;
    expect(isDraftCopyHiddenForTarget(target, "do_not_use")).toBe(true);
    expect(isDraftCopyHiddenForTarget(target, "draft_ready")).toBe(false);
  });

  it("computes progress summary counts from stored statuses", () => {
    const targets = [
      mapCsvRowToTarget({ ...baseTargetRow, target_rank: "1" })!,
      mapCsvRowToTarget({
        ...baseTargetRow,
        organization_id: "org-2",
        target_rank: "2",
        is_fallback: "true",
        verification_status: "fallback_only",
      })!,
    ];

    const statuses = normalizeTargetStatuses(targets, {
      [targets[0]!.id]: {
        targetId: targets[0]!.id,
        status: "source_verified",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      [targets[1]!.id]: {
        targetId: targets[1]!.id,
        status: "draft_ready",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    }, []);

    const progress = computeTargetStatusProgress(targets, statuses);
    expect(progress.verified).toBe(1);
    expect(progress.draftReady).toBe(1);
    expect(progress.total).toBe(2);
  });
});
