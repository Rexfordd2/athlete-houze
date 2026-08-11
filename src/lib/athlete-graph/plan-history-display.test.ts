import { describe, expect, it } from "vitest";
import {
  formatPlanHistoryCell,
  formatPlanHistoryDate,
  formatPlanHistorySnippet,
} from "./plan-history-display";
import { parsePlanJson } from "./parse-plan-json";

const completePlan = {
  focus: "Recruiting outreach",
  trainingMission: {
    whatToTrain: "Slot break acceleration",
    whyItMatters: "Builds separation",
    howToTrainIt: "3x10 slot breaks",
    playStyleConnection: "Tempo/spread",
    expectedOutcome: "Cleaner first five yards",
  },
  contentMission: {
    whatToCapture: "Slot break drill",
    cameraAngle: "Sideline low",
    hook: "Separation starts first",
    caption: "First step wins",
    repurposeUses: ["Instagram reel"],
  },
  recruitingMission: {
    schoolFitReason: "RPO values YAC",
    messageDraft:
      "Coach — Jaylen Carter, 2027 WR. Separation and YAC focus. Film attached for review this week.",
    followUpDate: "2026-07-10",
  },
  opportunityMission: {
    currentUnlockCondition: "Post 1 local community story this weekend",
    sponsorOrAlumniFit: "Local food category",
    nextStep: "Film community training story",
  },
  parentSummary: "Strong recruiting focus week.",
  generatedAt: "2026-07-11T12:00:00.000Z",
  confidenceScore: 0.84,
  humanReviewRequired: true,
  approvalStatus: "needs_review" as const,
};

describe("parsePlanJson", () => {
  it("accepts a complete autopilot plan", () => {
    const parsed = parsePlanJson(completePlan);
    expect(parsed).not.toBeNull();
    expect(parsed?.recruitingMission.messageDraft).toContain("Jaylen");
    expect(parsed?.opportunityMission.currentUnlockCondition).toContain(
      "community",
    );
  });

  it("rejects trainingMission-only payloads that previously passed the loose cast", () => {
    const incomplete = {
      trainingMission: { whatToTrain: "only this" },
    };
    expect(parsePlanJson(incomplete)).toBeNull();
  });

  it("rejects plans with missing messageDraft (History .slice crash path)", () => {
    const missingDraft = {
      ...completePlan,
      recruitingMission: {
        schoolFitReason: "fit",
        followUpDate: "2026-07-10",
        // messageDraft omitted
      },
    };
    expect(parsePlanJson(missingDraft as Record<string, unknown>)).toBeNull();
  });

  it("rejects plans with null currentUnlockCondition", () => {
    const nullUnlock = {
      ...completePlan,
      opportunityMission: {
        ...completePlan.opportunityMission,
        currentUnlockCondition: null,
      },
    };
    expect(parsePlanJson(nullUnlock as unknown as Record<string, unknown>)).toBeNull();
  });

  it("rejects null, undefined, and non-objects", () => {
    expect(parsePlanJson(null)).toBeNull();
    expect(parsePlanJson(undefined)).toBeNull();
    expect(parsePlanJson("string" as unknown as Record<string, unknown>)).toBeNull();
  });

  it("rejects malformed nested mission objects", () => {
    expect(
      parsePlanJson({
        ...completePlan,
        recruitingMission: "not-an-object",
      } as unknown as Record<string, unknown>),
    ).toBeNull();
  });
});

describe("formatPlanHistorySnippet", () => {
  it("truncates long recruiting drafts with an ellipsis", () => {
    const draft = completePlan.recruitingMission.messageDraft;
    const snippet = formatPlanHistorySnippet(draft, 48);
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet.length).toBe(49);
    expect(snippet.startsWith(draft.slice(0, 48))).toBe(true);
  });

  it("does not throw on undefined or null (former .slice crash)", () => {
    expect(formatPlanHistorySnippet(undefined, 48)).toBe("—");
    expect(formatPlanHistorySnippet(null, 40)).toBe("—");
  });

  it("does not render [object Object] for object payloads", () => {
    expect(formatPlanHistorySnippet({ nested: true }, 40)).toBe("—");
    expect(formatPlanHistoryCell({ nested: true })).toBe("—");
  });

  it("does not render NaN or blank strings", () => {
    expect(formatPlanHistoryCell(Number.NaN)).toBe("—");
    expect(formatPlanHistoryCell("   ")).toBe("—");
    expect(formatPlanHistoryCell(42)).toBe("42");
  });

  it("returns short strings unchanged", () => {
    expect(formatPlanHistorySnippet("Short draft", 48)).toBe("Short draft");
  });
});

describe("formatPlanHistoryDate", () => {
  it("formats valid dates", () => {
    const d = new Date("2026-07-11T00:00:00.000Z");
    expect(formatPlanHistoryDate(d)).not.toBe("—");
    expect(formatPlanHistoryDate(d)).not.toMatch(/Invalid/i);
  });

  it("returns em dash for invalid dates", () => {
    expect(formatPlanHistoryDate(new Date(Number.NaN))).toBe("—");
  });
});
