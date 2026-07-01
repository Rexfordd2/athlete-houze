import { describe, expect, it } from "vitest";
import { computeMomentumScores } from "@/lib/athlete-graph/compute-momentum-scores";
import {
  createMockAthleteGraphContext,
} from "@/lib/athlete-graph/__fixtures__/mock-context";
import type { AthleteGraphContext } from "@/lib/athlete-graph/types";

function assertAthleteGraphContextShape(ctx: AthleteGraphContext) {
  expect(ctx.athleteId).toBeTruthy();
  expect(ctx.displayName).toBeTruthy();
  expect(ctx.performance).toBeDefined();
  expect(ctx.content).toBeDefined();
  expect(ctx.recruiting).toBeDefined();
  expect(ctx.brandOpportunity).toBeDefined();
  expect(ctx.reports).toBeDefined();
  expect(ctx.agents).toBeDefined();
  expect(ctx.plans).toBeDefined();
  expect(Array.isArray(ctx.performance.trainingSessions)).toBe(true);
  expect(Array.isArray(ctx.content.posts)).toBe(true);
  expect(Array.isArray(ctx.recruiting.targets)).toBe(true);
}

describe("computeMomentumScores", () => {
  it("returns five scores with required fields", () => {
    const ctx = createMockAthleteGraphContext();
    const scores = computeMomentumScores(ctx);

    for (const key of [
      "performance",
      "content",
      "audience",
      "recruiting",
      "opportunity",
    ] as const) {
      const score = scores[key];
      expect(score.score).toBeGreaterThanOrEqual(0);
      expect(score.score).toBeLessThanOrEqual(100);
      expect(["weak", "building", "strong", "elite"]).toContain(score.status);
      expect(score.explanation).toBeTruthy();
      expect(score.topSignals.length).toBeGreaterThan(0);
      expect(score.nextBestAction).toBeTruthy();
    }
  });

  it("increases content score with more published posts", () => {
    const baseline = computeMomentumScores(createMockAthleteGraphContext());
    const boosted = computeMomentumScores(
      createMockAthleteGraphContext({
        content: {
          ...createMockAthleteGraphContext().content,
          posts: [
            ...createMockAthleteGraphContext().content.posts,
            {
              id: "p2",
              athleteId: "00000000-0000-4000-8000-000000000001",
              platform: "instagram",
              caption: "Another post",
              hook: "Hook",
              contentAssetId: null,
              status: "posted",
              postedAt: new Date(),
              createdAt: new Date(),
            },
          ],
        },
      }),
    );

    expect(boosted.content.score).toBeGreaterThanOrEqual(baseline.content.score);
  });
});

describe("buildAthleteContext shape", () => {
  it("mock context satisfies AthleteGraphContext contract", () => {
    const ctx = createMockAthleteGraphContext();
    assertAthleteGraphContextShape(ctx);
    expect(ctx.targetSchoolNames).toContain("University of Oregon");
    expect(ctx.topRecruitingTarget?.schoolName).toBe("University of Oregon");
  });
});
