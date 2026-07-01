import { describe, expect, it } from "vitest";
import { autopilotPlanOutputSchema } from "@/lib/autopilot/schemas";

describe("generateDailyAutopilotPlan shape", () => {
  it("validates structured autopilot plan output", () => {
    const plan = autopilotPlanOutputSchema.parse({
      focus: "Performance separation",
      trainingMission: {
        whatToTrain: "Release drill + first-step angle work",
        whyItMatters: "Improves top-of-route separation",
        howToTrainIt: "Release rep series → angle cones (45 min)",
        playStyleConnection: "Spread/RPO slot usage",
        expectedOutcome: "Cleaner separation in first 5 yards",
      },
      contentMission: {
        whatToCapture: "Film release rep + angle drill; 15s vertical",
        cameraAngle: "Low angle, 15s vertical",
        hook: "Detail beats hype",
        caption: "Release, angle, finish.",
        repurposeUses: ["Instagram reel", "Recruiting film link"],
      },
      recruitingMission: {
        schoolFitReason: "Spread tempo maximizes slot/YAC skill set",
        messageDraft: "Coach — I'm Jaylen Carter, 2027 WR...",
        followUpDate: "2026-07-06",
      },
      opportunityMission: {
        currentUnlockCondition: "Log 2 recovery sessions this week",
        sponsorOrAlumniFit: "Recovery sponsors · alumni training credits",
        nextStep: "Log recovery session after practice",
      },
      parentSummary:
        "Jaylen is progressing on release technique and recruiting outreach this week.",
      generatedAt: new Date().toISOString(),
      confidenceScore: 0.85,
      humanReviewRequired: true,
      reviewReason: "Recruiting message draft",
      approvalStatus: "needs_review",
    });

    expect(plan.trainingMission.whatToTrain).toContain("Release");
    expect(plan.contentMission.repurposeUses.length).toBeGreaterThan(0);
    expect(plan.approvalStatus).toBe("needs_review");
  });
});
