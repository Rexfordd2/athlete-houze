import { describe, expect, it } from "vitest";
import { buildAthleteContext } from "@/lib/athlete-graph/build-athlete-context";
import { createMockAthleteGraphContext } from "@/lib/athlete-graph/__fixtures__/mock-context";
import type { AthleteGraphContext } from "@/lib/athlete-graph/types";

const ATHLETE_ID = "00000000-0000-4000-8000-000000000001";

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
  expect(ctx.builtAt).toBeTruthy();
}

describe("buildAthleteContext", () => {
  it("mock fixture satisfies AthleteGraphContext contract", () => {
    const ctx = createMockAthleteGraphContext();
    assertAthleteGraphContextShape(ctx);
    expect(ctx.targetSchoolNames).toContain("University of Oregon");
    expect(ctx.topRecruitingTarget?.schoolName).toBe("University of Oregon");
    expect(ctx.agents.recentRuns).toBeDefined();
  });

  it("throws when athlete is missing", async () => {
    const db = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([]),
          }),
        }),
      }),
    };

    await expect(buildAthleteContext(db as never, ATHLETE_ID)).rejects.toThrow(
      /not found/i,
    );
  });
});
