import { describe, expect, it } from "vitest";
import {
  getWeeklyTrackerPlanForDisplay,
  weeklyPlanDisplayHasDraftInstructions,
} from "./weekly-tracker-display";
import { buildPlainEnglishWeeklyPlan } from "./weekly-plan-copy";
import { buildWeeklyPlanActions } from "./build-weekly-plan-actions";
import type { AthleteFacingWeeklyPackage, RecruitingTarget } from "./types";
import { createDefaultWeeklyTracker } from "./weekly-tracker";

function makeTarget(pathType: string): RecruitingTarget {
  return {
    id: "t1",
    athleteId: "a1",
    organizationId: "o1",
    organizationName: "Test College",
    opportunityLevel: "college_d2",
    bestContactPathType: pathType,
    bestContactUrl: "https://example.edu/path",
    verificationStatus: "verified_current",
    contactPriority: "high",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "",
    fitReason: "Strong fit in TX region",
    whyRecommended: "",
    riskWarning: "",
    reviewFlags: [],
  };
}

function makePkg(
  pathType: string,
  drafts = 0,
): AthleteFacingWeeklyPackage {
  return {
    parsedAt: new Date().toISOString(),
    best25Targets: pathType ? [makeTarget(pathType)] : [],
    additional75Targets: [],
    outreachDrafts:
      drafts > 0
        ? Array.from({ length: drafts }, (_, i) => ({
            id: `d${i}`,
            athleteId: "a1",
            organizationName: "Test College",
            draftSubject: "Hello",
            draftBody: "Body",
            followUpDays: 7,
            warnings: "",
            draftOnly: true as const,
          }))
        : [],
    missingProof: [],
    pathwaySummary: null,
  };
}

describe("weekly tracker display adapter", () => {
  it("zero drafts removes make/send-draft instructions for staff directory", () => {
    const plan = getWeeklyTrackerPlanForDisplay("staff_directory_available");
    const text = plan.flatMap((d) => d.tasks).join(" ");
    expect(text).not.toMatch(/Make 3 message drafts/i);
    expect(text).not.toMatch(/Send your first messages/i);
    expect(weeklyPlanDisplayHasDraftInstructions("staff_directory_available")).toBe(
      false,
    );
  });

  it("questionnaire plan uses questionnaire actions", () => {
    const text = getWeeklyTrackerPlanForDisplay("questionnaire_available")
      .flatMap((d) => d.tasks)
      .join(" ");
    expect(text).toMatch(/questionnaire/i);
    expect(text).not.toMatch(/Make 3 message drafts/i);
  });

  it("pending-enrichment plan uses research actions", () => {
    const text = getWeeklyTrackerPlanForDisplay("contact_enrichment_pending")
      .flatMap((d) => d.tasks)
      .join(" ");
    expect(text).toMatch(/official football program pages/i);
    expect(text).not.toMatch(/Make 3 message drafts/i);
  });

  it("positive-draft plan keeps draft-oriented tasks", () => {
    expect(weeklyPlanDisplayHasDraftInstructions("drafts_available")).toBe(true);
    const text = getWeeklyTrackerPlanForDisplay("drafts_available")
      .flatMap((d) => d.tasks)
      .join(" ");
    expect(text).toMatch(/Make 3 message drafts/i);
  });

  it("preserves day ids across states", () => {
    for (const state of [
      "drafts_available",
      "questionnaire_available",
      "staff_directory_available",
      "official_program_paths_only",
      "contact_enrichment_pending",
      "completed_empty",
    ] as const) {
      expect(getWeeklyTrackerPlanForDisplay(state).map((d) => d.id)).toEqual([
        "day1",
        "day2",
        "day3",
        "day5",
        "day7",
      ]);
    }
  });
});

describe("weekly plan copy + actions", () => {
  it("zero-draft plain-English plan avoids draft copy/send steps", () => {
    const lines = buildPlainEnglishWeeklyPlan(
      makePkg("staff_directory"),
      0,
    ).join(" ");
    expect(lines).not.toMatch(/Copy a message draft/i);
    expect(lines).not.toMatch(/Send the message yourself/i);
    expect(lines).toMatch(/staff directories/i);
  });

  it("positive-draft plain-English plan keeps draft steps", () => {
    const lines = buildPlainEnglishWeeklyPlan(makePkg("staff_directory", 2), 2).join(
      " ",
    );
    expect(lines).toMatch(/Copy a message draft/i);
  });

  it("buildWeeklyPlanActions uses adapted zero-draft reasons", () => {
    const actions = buildWeeklyPlanActions({
      sessionId: "00000000-0000-4000-8000-000000000001",
      primaryAction: {
        actionKey: "sources_need_verification",
        title: "Open your board",
        whyItMatters: "Review schools",
        estimatedEffort: "5 minutes",
        destinationRoute: "/dashboard/recruiting-board/board",
        ctaLabel: "Open board",
        blocking: false,
      },
      package: makePkg("staff_directory"),
      weeklyTracker: createDefaultWeeklyTracker(),
      draftCount: 0,
    });
    const blob = [...actions.primary, ...actions.secondary]
      .map((a) => `${a.title} ${a.reason}`)
      .join(" ");
    expect(blob).not.toMatch(/Make 3 message drafts/i);
    expect(blob).not.toMatch(/Send your first messages/i);
    const ids = actions.primary.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
