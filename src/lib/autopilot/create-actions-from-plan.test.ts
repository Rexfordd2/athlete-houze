import { describe, expect, it } from "vitest";
import {
  ACTION_KEYS,
  buildActionDrafts,
  isPreservedAction,
} from "./create-actions-from-plan";
import { autopilotPlanOutputSchema } from "./schemas";
import type { AutopilotPlanOutput } from "./schemas";

const fixturePlan: AutopilotPlanOutput = autopilotPlanOutputSchema.parse({
  focus: "Performance separation",
  trainingMission: {
    whatToTrain: "Complete first-step angle release progression",
    whyItMatters: "Improves separation",
    howToTrainIt: "Release reps → angle cones (45 min)",
    playStyleConnection: "Spread slot",
    expectedOutcome: "Performance +2",
  },
  contentMission: {
    whatToCapture: "Film bad rep → correction → improved rep from side angle",
    cameraAngle: "Side angle",
    hook: "Watch the fix",
    caption: "Rep to rep",
    repurposeUses: ["IG Reel"],
  },
  recruitingMission: {
    schoolFitReason: "Oregon spread fit",
    messageDraft: "Coach — film attached",
    followUpDate: "2026-07-06",
  },
  opportunityMission: {
    currentUnlockCondition: "Mock recovery sponsor post",
    sponsorOrAlumniFit: "Recovery · Alumni",
    nextStep: "Complete mock recovery sponsor post",
    alumniImpactUnlock: {
      currentCredits: 2,
      unlockCondition: "4 brand-safe posts + 1 parent-approved clip",
      status: "in_progress",
      potentialUses: ["Training credit"],
    },
  },
  parentSummary: "Review weekly summary",
  generatedAt: new Date().toISOString(),
  confidenceScore: 0.85,
  humanReviewRequired: true,
  approvalStatus: "needs_review",
});

describe("createActionsFromPlan", () => {
  it("creates expected action categories from plan shape", () => {
    const drafts = buildActionDrafts(fixturePlan);
    const categories = drafts.map((draft) => draft.category);

    expect(fixturePlan.trainingMission.whatToTrain).toContain("first-step");
    expect(fixturePlan.contentMission.whatToCapture).toContain("Film");
    expect(fixturePlan.opportunityMission.alumniImpactUnlock?.unlockCondition).toBeTruthy();
    expect(categories).toEqual([
      "training",
      "content",
      "recruiting",
      "recruiting",
      "opportunity",
      "recovery",
      "parent",
    ]);
  });

  it("uses stable action keys per category", () => {
    const drafts = buildActionDrafts(fixturePlan);
    expect(drafts.map((draft) => draft.actionKey)).toEqual([
      ACTION_KEYS.training,
      ACTION_KEYS.content,
      ACTION_KEYS.recruiting,
      ACTION_KEYS.fitmap,
      ACTION_KEYS.opportunity,
      ACTION_KEYS.recovery,
      ACTION_KEYS.parent,
    ]);
    const fitMap = drafts.find((draft) => draft.actionKey === ACTION_KEYS.fitmap);
    expect(fitMap?.instructions).toMatch(/Do not send email or SMS/i);
  });

  it("attaches alumni unlock instructions to the opportunity action, not FitMap", () => {
    const drafts = buildActionDrafts(fixturePlan);
    const fitMap = drafts.find((draft) => draft.actionKey === ACTION_KEYS.fitmap);
    const opportunity = drafts.find((draft) => draft.actionKey === ACTION_KEYS.opportunity);
    expect(opportunity?.instructions).toMatch(/Alumni unlock/);
    expect(fitMap?.instructions).not.toMatch(/Alumni unlock/);
  });

  it("keeps training completable as planning work when training still needs review", () => {
    const drafts = buildActionDrafts(fixturePlan, {
      trainingHumanReviewRequired: true,
    });
    const training = drafts.find((draft) => draft.actionKey === ACTION_KEYS.training);
    expect(training?.humanReviewRequired).toBe(false);
    expect(training?.instructions).toMatch(/planning step|coach/i);
  });

  it("preserves completed, submitted, and reviewed action identities", () => {
    expect(
      isPreservedAction({
        status: "completed",
        completedAt: new Date(),
        approvalStatus: "draft",
      } as never),
    ).toBe(true);
    expect(
      isPreservedAction({
        status: "submitted",
        completedAt: null,
        approvalStatus: "draft",
      } as never),
    ).toBe(true);
    expect(
      isPreservedAction({
        status: "todo",
        completedAt: null,
        approvalStatus: "approved",
      } as never),
    ).toBe(true);
    expect(
      isPreservedAction({
        status: "todo",
        completedAt: null,
        approvalStatus: "draft",
      } as never),
    ).toBe(false);
  });
});
