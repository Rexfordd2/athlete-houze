import { describe, expect, it } from "vitest";
import {
  buildSessionResumeSummary,
  formatSessionCreatedDate,
  isSessionResumable,
  RECENT_SESSION_MAX_AGE_MS,
} from "./session-resume";
import { getContinueBoardHref } from "./session-resume-client";
import { createDefaultWeeklyTracker } from "./weekly-tracker";
import type { RecruitingBoardSession } from "./types";

function makeSession(
  overrides: Partial<RecruitingBoardSession> = {},
): RecruitingBoardSession {
  const now = "2026-07-01T12:00:00.000Z";
  return {
    id: "session-resume-test",
    status: "completed",
    stage: "done",
    createdAt: "2026-06-15T10:00:00.000Z",
    updatedAt: now,
    intake: {
      athleteId: "athlete-1",
      position: "WR",
      gradYear: "2027",
      currentLevel: "high_school",
      desiredLevels: ["college_fcs", "college_d2"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "medium",
    },
    jobLog: [],
    package: {
      parsedAt: now,
      best25Targets: [],
      additional75Targets: [],
      outreachDrafts: [],
      missingProof: [],
      pathwaySummary: null,
      targetExpansionReportMd: "",
      readmeWeeklyUseMd: "",
    },
    verifications: [],
    weeklyTracker: createDefaultWeeklyTracker(new Date(now)),
    targetStatuses: {},
    ...overrides,
  };
}

describe("session resume", () => {
  it("formats created date in plain English", () => {
    const label = formatSessionCreatedDate("2026-06-15T10:00:00.000Z");
    expect(label).toMatch(/2026/);
    expect(label).not.toMatch(/\.json|\.data/i);
  });

  it("builds resume summary with athlete-facing counts", () => {
    const session = makeSession({
      targetStatuses: {
        "org-1": {
          targetId: "org-1",
          status: "draft_ready",
          updatedAt: "2026-07-01T12:00:00.000Z",
        },
        "org-2": {
          targetId: "org-2",
          status: "follow_up_needed",
          updatedAt: "2026-07-01T12:00:00.000Z",
        },
      },
      verifications: [
        {
          targetId: "org-1",
          sourceUrl: "https://example.edu",
          verifiedAt: "2026-07-01T12:00:00.000Z",
        },
      ],
      package: {
        ...makeSession().package!,
        best25Targets: [
          {
            id: "org-1",
            athleteId: "athlete-1",
            organizationId: "org-1",
            organizationName: "Test U",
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
          },
          {
            id: "org-2",
            athleteId: "athlete-1",
            organizationId: "org-2",
            organizationName: "Other U",
            opportunityLevel: "college_d2",
            bestContactPathType: "staff_directory",
            bestContactUrl: "https://other.edu",
            verificationStatus: "needs_review",
            contactPriority: "secondary",
            recheckAfter: "",
            nextAction: "",
            warnings: "",
            missingProof: "",
            targetTier: "best_25",
            targetRank: 2,
            pathwayType: "tackle",
            isFallback: false,
            whyThisTarget: "",
            expansionTier: "nearby_fit",
            fitReason: "",
            whyRecommended: "",
            riskWarning: "",
            reviewFlags: [],
          },
        ],
      },
    });

    const summary = buildSessionResumeSummary(session, new Date("2026-07-09T12:00:00.000Z"));
    expect(summary.position).toBe("WR");
    expect(summary.isDevDemo).toBe(false);
    expect(summary.desiredLevelsLabel).toContain("Division I (FCS)");
    expect(summary.verifiedCount).toBe(1);
    expect(summary.draftReadyCount).toBe(1);
    expect(summary.followUpNeededCount).toBe(1);
    expect(summary.boardHref).toContain("session=");
    expect(summary.boardHref).not.toMatch(/\.json|\.data/i);
    expect(summary.canOpenPlan).toBe(true);
  });

  it("routes in-progress sessions back to build progress", () => {
    const summary = buildSessionResumeSummary(
      makeSession({ status: "running", stage: "building_map" }),
    );
    expect(getContinueBoardHref(summary)).toBe(summary.buildHref);
    expect(summary.canOpenPlan).toBe(false);
  });

  it("treats recently updated sessions as resumable", () => {
    const recent = makeSession({ updatedAt: new Date().toISOString() });
    expect(isSessionResumable(recent)).toBe(true);

    const stale = makeSession({
      updatedAt: new Date(Date.now() - RECENT_SESSION_MAX_AGE_MS - 1000).toISOString(),
    });
    expect(isSessionResumable(stale)).toBe(false);
  });
});
