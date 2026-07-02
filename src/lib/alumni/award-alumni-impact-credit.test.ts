import { describe, expect, it, vi } from "vitest";
import { awardAlumniImpactCredit } from "./award-alumni-impact-credit";

describe("awardAlumniImpactCredit", () => {
  it("returns existing credit for duplicate unlock key", async () => {
    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([{ id: "credit-1" }]),
        }),
      }),
    });
    const insert = vi.fn();
    const db = { select, insert } as never;

    const result = await awardAlumniImpactCredit(db, {
      athleteId: "athlete-1",
      alumniFundId: "fund-1",
      sourceActionId: "action-1",
      unlockKey: "alumni-growth-credit-v1",
      reason: "Eligible unlock",
    });

    expect(result.alreadyExists).toBe(true);
    expect(result.awarded).toBe(false);
    expect(insert).not.toHaveBeenCalled();
  });
});
