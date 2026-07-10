import { describe, expect, it } from "vitest";
import {
  buildCoachReviewPayload,
  buildCoachWarningRows,
  createCoachNote,
  formatCoachIntakeSummary,
  isCoachReviewEnabled,
  mapCoachTargetAction,
  sanitizeCoachNote,
} from "./coach-review";
import { mapCsvRowToTarget } from "./safety-gates";
import type { RecruitingBoardSession } from "./types";
import { createDefaultWeeklyTracker } from "./weekly-tracker";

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

function makeSession(overrides: Partial<RecruitingBoardSession> = {}): RecruitingBoardSession {
  const target = mapCsvRowToTarget(baseTargetRow)!;
  return {
    id: "session-test",
    status: "completed",
    stage: "done",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    intake: {
      athleteId: "web-athlete-1",
      position: "WR",
      gradYear: "2027",
      currentLevel: "high_school",
      desiredLevels: ["college_fcs"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "medium",
      filmLinkOptional: "https://example.com/film",
    },
    jobLog: [],
    package: {
      parsedAt: "2026-01-01T00:00:00Z",
      best25Targets: [target],
      additional75Targets: [],
      outreachDrafts: [
        {
          id: "draft-1",
          athleteId: "web-athlete-1",
          organizationName: "Test University",
          draftSubject: "Hello",
          draftBody: "Draft body",
          followUpDays: 7,
          warnings: "",
          draftOnly: true,
        },
      ],
      missingProof: [
        {
          athleteId: "web-athlete-1",
          proofItem: "Game or training film link",
          priority: "high",
          notes: "",
        },
      ],
      pathwaySummary: null,
      targetExpansionReportMd: "",
      readmeWeeklyUseMd: "",
    },
    verifications: [],
    weeklyTracker: createDefaultWeeklyTracker(),
    coachNotes: [],
    ...overrides,
  };
}

describe("coach review mode", () => {
  it("is enabled in non-production by default", () => {
    expect(isCoachReviewEnabled()).toBe(true);
  });

  it("maps coach actions to athlete workflow statuses", () => {
    expect(mapCoachTargetAction("needs_review")).toBe("needs_review");
    expect(mapCoachTargetAction("do_not_use")).toBe("do_not_use");
    expect(mapCoachTargetAction("safe_to_verify")).toBe("new");
  });

  it("builds public intake summary without private stripped fields", () => {
    const summary = formatCoachIntakeSummary(makeSession().intake);
    expect(summary.Position).toBe("WR");
    expect(summary["Film link"]).toContain("https://");
    expect(JSON.stringify(summary)).not.toMatch(/parent|phone|address/i);
  });

  it("builds review payload counts and excludes private email fields", () => {
    const payload = buildCoachReviewPayload(makeSession());
    expect(payload.outputCounts.best25).toBe(1);
    expect(payload.outputCounts.drafts).toBe(1);
    expect(payload.outputCounts.missingProof).toBe(1);
    expect(payload.top5Targets).toHaveLength(1);
    expect(payload.proofChecklist.length).toBeGreaterThan(0);
    expect(JSON.stringify(payload)).not.toMatch(/best_email|coach@example.edu/);
  });

  it("creates warning rows for fallback targets", () => {
    const fallback = mapCsvRowToTarget({
      ...baseTargetRow,
      is_fallback: "true",
      verification_status: "fallback_only",
      contact_priority: "fallback",
    })!;
    const rows = buildCoachWarningRows(
      makeSession({
        package: {
          ...makeSession().package!,
          best25Targets: [fallback],
        },
      }),
    );
    expect(rows.some((row) => row.labels.includes("Fallback path only"))).toBe(true);
  });

  it("sanitizes coach notes", () => {
    const note = createCoachNote("  Checked source page.  ");
    expect(note.text).toBe("Checked source page.");
    expect(sanitizeCoachNote("x".repeat(1200))).toHaveLength(1000);
  });
});
