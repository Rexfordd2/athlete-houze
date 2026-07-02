import { describe, expect, it } from "vitest";
import { checkAlumniImpactEligibility } from "./check-alumni-impact-eligibility";
import { createMockAthleteGraphContext } from "@/lib/athlete-graph/__fixtures__/mock-context";

describe("checkAlumniImpactEligibility", () => {
  it("returns locked when content proof is insufficient", () => {
    const ctx = createMockAthleteGraphContext({
      content: {
        assets: [{ id: "a1" } as never],
        posts: [],
        metrics: [],
      },
    });

    const result = checkAlumniImpactEligibility(ctx);
    expect(result.status).toBe("locked");
    expect(result.unlockKey).toBe("alumni-growth-credit-v1");
  });
});
