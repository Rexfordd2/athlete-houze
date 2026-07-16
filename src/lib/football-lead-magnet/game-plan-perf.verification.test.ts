import { describe, expect, it } from "vitest";
import {
  buildFootballGamePlan,
  FOOTBALL_PUBLIC_GAME_PLAN_MAX_BYTES,
} from "@/lib/football-lead-magnet";

/**
 * Local performance verification for the game-plan service boundary.
 * Not a load test — bounded sequential + low concurrency checks only.
 */
describe("game-plan local performance verification", () => {
  const intake = {
    currentLevel: "high_school",
    gradYear: "2026",
    urgency: "medium",
  } as const;

  it("handles 10 sequential + 5 concurrent + degraded cases without hangs", async () => {
    const sequential = [];
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now();
      const plan = buildFootballGamePlan({
        sessionId: `perf-seq-${i}`,
        status: i === 7 ? "failed" : "completed",
        stage: "done",
        targets: [],
        publicError: i === 7 ? "Engine unavailable" : undefined,
        intake,
      });
      sequential.push({
        ms: performance.now() - t0,
        mode: plan.mode,
        actions: plan.immediateActions.length,
        save: plan.saveUnlocks.length > 0,
        bytes: new TextEncoder().encode(JSON.stringify(plan)).length,
      });
    }

    const concurrent = await Promise.all(
      Array.from({ length: 5 }, async (_, i) => {
        const t0 = performance.now();
        const plan = buildFootballGamePlan({
          sessionId: `perf-c-${i}`,
          status: "failed",
          stage: "queued",
          targets: [],
          publicError: "Engine unavailable",
          intake,
        });
        return {
          ms: performance.now() - t0,
          mode: plan.mode,
          actions: plan.immediateActions.length,
          save: plan.saveUnlocks.length > 0,
          bytes: new TextEncoder().encode(JSON.stringify(plan)).length,
        };
      }),
    );

    const engineUnavailable = buildFootballGamePlan({
      sessionId: "perf-engine",
      status: "failed",
      stage: "queued",
      targets: [],
      publicError: "timeout",
      intake,
    });
    const zeroSafe = buildFootballGamePlan({
      sessionId: "perf-zero",
      status: "completed",
      stage: "done",
      targets: [],
      intake,
    });
    const dupA = buildFootballGamePlan({
      sessionId: "perf-dup",
      status: "failed",
      stage: "queued",
      targets: [],
      publicError: "timeout",
      intake,
    });
    const dupB = buildFootballGamePlan({
      sessionId: "perf-dup",
      status: "failed",
      stage: "queued",
      targets: [],
      publicError: "timeout",
      intake,
    });

    for (const row of [...sequential, ...concurrent]) {
      expect(row.actions).toBeLessThanOrEqual(3);
      expect(row.save).toBe(true);
      expect(row.bytes).toBeLessThanOrEqual(FOOTBALL_PUBLIC_GAME_PLAN_MAX_BYTES);
      expect(row.ms).toBeLessThan(100);
    }
    expect(engineUnavailable.mode).toBe("engine_failed");
    expect(engineUnavailable.saveUnlocks.length).toBeGreaterThan(0);
    expect(zeroSafe.mode).toBe("empty");
    expect(zeroSafe.targetPreview).toEqual([]);
    expect(dupA.mode).toBe(dupB.mode);
    expect(JSON.stringify(engineUnavailable)).not.toMatch(/Fictional|Demo State University/i);
  });
});
