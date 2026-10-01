import { describe, expect, it, vi } from "vitest";
import { awardAlumniImpactCredit } from "./award-alumni-impact-credit";

describe("awardAlumniImpactCredit", () => {
  it("returns existing credit for duplicate unlock key via onConflictDoNothing", async () => {
    const onConflictDoNothing = vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([]),
    });
    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({ onConflictDoNothing }),
    });
    const select = vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([{ id: "credit-1" }]),
        }),
      }),
    });
    const db = { select, insert } as never;

    const result = await awardAlumniImpactCredit(db, {
      athleteId: "athlete-1",
      alumniFundId: "fund-1",
      sourceActionId: "action-1",
      unlockKey: "alumni-growth-credit-v1",
      reason: "Eligible unlock",
    });

    expect(result.existing).toBe(true);
    expect(result.awarded).toBe(false);
    expect(result.creditId).toBe("credit-1");
    expect(result.unlockKey).toBe("alumni-growth-credit-v1");
    expect(onConflictDoNothing).toHaveBeenCalled();
  });

  it("awards new credit when no conflict exists", async () => {
    const onConflictDoNothing = vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue([{ id: "credit-new" }]),
    });
    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({ onConflictDoNothing }),
    });
    const db = { insert } as never;

    const result = await awardAlumniImpactCredit(db, {
      athleteId: "athlete-1",
      alumniFundId: "fund-1",
      sourceActionId: "action-1",
      unlockKey: "alumni-growth-credit-v1",
      reason: "Eligible unlock",
    });

    expect(result.existing).toBe(false);
    expect(result.awarded).toBe(true);
    expect(result.creditId).toBe("credit-new");
    expect(result.unlockKey).toBe("alumni-growth-credit-v1");
  });
});
