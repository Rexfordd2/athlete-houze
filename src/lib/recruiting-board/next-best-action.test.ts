import { describe, expect, it } from "vitest";
import {
  findNextDraftToPersonalize,
  findNextTrackerDay,
  findNextUnverifiedBoardItem,
} from "./next-best-action";
import { createDefaultWeeklyTracker } from "./weekly-tracker";
import type { BoardTargetViewContext } from "./target-board";
import type { OutreachDraft, RecruitingTarget } from "./types";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "t1",
    athleteId: "athlete-1",
    organizationId: "org-1",
    targetRank: 1,
    organizationName: "Example U",
    opportunityLevel: "college_d2",
    bestContactPathType: "web",
    bestContactUrl: "https://example.edu/recruiting",
    verificationStatus: "unverified",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "",
    reviewFlags: [],
    fitReason: "Near your region",
    whyRecommended: "",
    whyThisTarget: "",
    expansionTier: "nearby_fit",
    pathwayType: "tackle",
    isFallback: false,
    missingProof: "",
    warnings: "",
    riskWarning: "",
    targetTier: "best_25",
    ...overrides,
  };
}

function makeBoardItem(
  target: RecruitingTarget,
  verified = false,
  sourceOpened = false,
): BoardTargetViewContext {
  return { target, verified, sourceOpened };
}

describe("findNextUnverifiedBoardItem", () => {
  it("prefers eligible top-verify candidates over excluded higher ranks", () => {
    const stale = makeTarget({
      id: "stale",
      targetRank: 1,
      organizationName: "Stale School",
      reviewFlags: ["stale"],
    });
    const good = makeTarget({
      id: "good",
      targetRank: 5,
      organizationName: "Good School",
    });
    const next = findNextUnverifiedBoardItem([
      makeBoardItem(stale),
      makeBoardItem(good),
    ]);
    expect(next?.target.id).toBe("good");
  });

  it("skips verified and do-not-use targets", () => {
    const verified = makeTarget({ id: "done", targetRank: 1 });
    const blocked = makeTarget({
      id: "blocked",
      targetRank: 2,
      contactPriority: "do_not_use",
    });
    const open = makeTarget({ id: "open", targetRank: 3 });
    const next = findNextUnverifiedBoardItem([
      makeBoardItem(verified, true),
      makeBoardItem(blocked),
      makeBoardItem(open),
    ]);
    expect(next?.target.id).toBe("open");
  });
});

describe("findNextDraftToPersonalize", () => {
  const draft: OutreachDraft = {
    id: "d1",
    athleteId: "athlete-1",
    organizationName: "Example U",
    draftSubject: "Hello",
    draftBody: "Body",
    followUpDays: 7,
    warnings: "",
    draftOnly: true,
  };

  it("returns null when outreach is locked", () => {
    expect(
      findNextDraftToPersonalize({
        drafts: [draft],
        targets: [makeTarget()],
        targetStatuses: {},
        outreachUnlocked: false,
      }),
    ).toBeNull();
  });

  it("skips drafts hidden by do-not-use status", () => {
    const target = makeTarget({ organizationName: "Example U" });
    expect(
      findNextDraftToPersonalize({
        drafts: [draft],
        targets: [target],
        targetStatuses: { [target.id]: { status: "do_not_use" } },
        outreachUnlocked: true,
      }),
    ).toBeNull();
  });
});

describe("findNextTrackerDay", () => {
  it("returns the first incomplete day", () => {
    const tracker = createDefaultWeeklyTracker();
    tracker.days.day1.status = "done";
    tracker.days.day2.status = "in_progress";
    expect(findNextTrackerDay(tracker)?.id).toBe("day2");
  });

  it("returns null when every day is done", () => {
    const tracker = createDefaultWeeklyTracker();
    for (const day of Object.values(tracker.days)) {
      day.status = "done";
    }
    expect(findNextTrackerDay(tracker)).toBeNull();
  });
});
