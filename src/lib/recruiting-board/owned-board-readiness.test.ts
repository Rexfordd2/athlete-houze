import { describe, expect, it } from "vitest";
import { resolveOwnedBoardReadiness } from "./owned-board-readiness";

describe("resolveOwnedBoardReadiness", () => {
  it("1. completed saved board with targets → ready", () => {
    const r = resolveOwnedBoardReadiness({
      status: "completed",
      best25Count: 12,
    });
    expect(r).toEqual({
      state: "ready",
      clientStatus: "completed",
      building: false,
      hasDurableBoard: true,
    });
  });

  it("2. completed zero-target board → empty (not building)", () => {
    const r = resolveOwnedBoardReadiness({
      status: "completed",
      best25Count: 0,
    });
    expect(r.state).toBe("empty");
    expect(r.building).toBe(false);
    expect(r.clientStatus).toBe("completed_empty");
  });

  it("2b. completed_empty lifecycle → empty", () => {
    const r = resolveOwnedBoardReadiness({
      status: "completed_empty",
      best25Count: 0,
    });
    expect(r.state).toBe("empty");
    expect(r.clientStatus).toBe("completed_empty");
    expect(r.hasDurableBoard).toBe(true);
  });

  it("3. stale building lifecycle with persisted targets → ready", () => {
    for (const status of ["pending", "running", "failed"] as const) {
      const r = resolveOwnedBoardReadiness({ status, best25Count: 5 });
      expect(r.state).toBe("ready");
      expect(r.clientStatus).toBe("completed");
      expect(r.building).toBe(false);
    }
  });

  it("4. truly unfinished pending/running with zero targets → building", () => {
    for (const status of ["pending", "running"] as const) {
      const r = resolveOwnedBoardReadiness({ status, best25Count: 0 });
      expect(r.state).toBe("building");
      expect(r.building).toBe(true);
      expect(r.clientStatus).toBe(status);
    }
  });

  it("5. zero targets do not produce building when completed", () => {
    const r = resolveOwnedBoardReadiness({
      status: "completed",
      best25Count: 0,
    });
    expect(r.state).not.toBe("building");
  });

  it("6. failed with no durable board is not ready and not building", () => {
    const r = resolveOwnedBoardReadiness({
      status: "failed",
      best25Count: 0,
    });
    expect(r.state).toBeUndefined();
    expect(r.building).toBe(false);
    expect(r.clientStatus).toBe("failed");
    expect(r.hasDurableBoard).toBe(false);
  });

  it("7. optional degraded on durable board → degraded", () => {
    const r = resolveOwnedBoardReadiness({
      status: "completed",
      best25Count: 3,
      optionalDegraded: true,
    });
    expect(r.state).toBe("degraded");
    expect(r.clientStatus).toBe("completed");
  });
});
