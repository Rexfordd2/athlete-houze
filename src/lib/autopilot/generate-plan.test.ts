import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { autopilotPlanOutputSchema } from "@/lib/autopilot/schemas";
import { planningTrainingMission } from "@/lib/autopilot/honest-plan";
import { createMockAthleteGraphContext } from "@/lib/athlete-graph/__fixtures__/mock-context";

describe("generateDailyAutopilotPlan shape", () => {
  it("validates structured autopilot plan output", () => {
    const plan = autopilotPlanOutputSchema.parse({
      focus: "Performance",
      trainingMission: {
        whatToTrain: "Plan today's training with a coach or parent",
        whyItMatters: "Saved notes come first",
        howToTrainIt: "Write one focus and available time",
        playStyleConnection: "Unknown until saved",
        expectedOutcome: "Planning step recorded",
      },
      contentMission: {
        whatToCapture: "Organize one existing clip",
        cameraAngle: "Use a saved angle if you already have one",
        hook: "Saved work, not hype",
        caption: "Training note",
        repurposeUses: ["Saved clip for your own record"],
      },
      recruitingMission: {
        schoolFitReason: "Research suggestion only",
        messageDraft: "Prepare a research note",
        followUpDate: "2026-07-06",
      },
      opportunityMission: {
        currentUnlockCondition: "Organize one proof item",
        sponsorOrAlumniFit: "Sponsor category unknown",
        nextStep: "Organize one proof item first",
      },
      parentSummary: "No training activity recorded yet this week.",
      generatedAt: new Date().toISOString(),
      confidenceScore: 0.4,
      humanReviewRequired: true,
      reviewReason: "Training",
      approvalStatus: "needs_review",
      trainingHumanReviewRequired: true,
    });

    expect(plan.trainingHumanReviewRequired).toBe(true);
    expect(plan.approvalStatus).toBe("needs_review");
  });

  it("does not delete plan actions or invent WR/slot fallbacks", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/autopilot/generate-plan.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/db\.delete\(autopilotActions\)/);
    expect(source).toContain("syncActionsFromPlan");
    expect(source).not.toContain("Release drill + first-step angle work");
    expect(source).not.toContain("SlotWR");
    expect(source).not.toContain("Alumni training credits available");
    expect(source).not.toContain("No overload flags");
    expect(source).toContain("trainingHumanReviewRequired");
  });

  it("does not hardcode WR/slot workouts in agent stubs", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/agents/definitions/index.ts"),
      "utf8",
    );
    expect(source).not.toContain("train separation");
    expect(source).not.toContain("SlotWR");
    expect(source).not.toContain("No overload flags");
  });

  it("gives sparse non-WR profiles a planning step", () => {
    const graph = createMockAthleteGraphContext({
      displayName: "Preview Athlete Reed",
      archetype: "Athlete",
      weaknesses: [],
      goals: [],
      athlete: {
        ...createMockAthleteGraphContext().athlete,
        displayName: "Preview Athlete Reed",
        positionCode: "QB",
      },
    });
    const mission = planningTrainingMission(graph);
    expect(mission.whatToTrain).toMatch(/plan/i);
    expect(mission.howToTrainIt).not.toMatch(/45/);
    expect(mission.howToTrainIt).toMatch(/pain or injury/i);
  });
});

