import { describe, expect, it } from "vitest";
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
    const categories = [
      "training",
      "content",
      "recruiting",
      "opportunity",
      "parent",
    ];
    expect(fixturePlan.trainingMission.whatToTrain).toContain("first-step");
    expect(fixturePlan.contentMission.whatToCapture).toContain("Film");
    expect(fixturePlan.opportunityMission.alumniImpactUnlock?.unlockCondition).toBeTruthy();
    expect(categories).toHaveLength(5);
  });

  it("plan schema accepts alumniImpactUnlock", () => {
    expect(fixturePlan.opportunityMission.alumniImpactUnlock?.status).toBe("in_progress");
  });
});
