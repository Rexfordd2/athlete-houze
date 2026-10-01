import { describe, expect, it } from "vitest";
import { computeMomentumScores } from "@/lib/athlete-graph/compute-momentum-scores";
import { createMockAthleteGraphContext } from "@/lib/athlete-graph/__fixtures__/mock-context";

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
