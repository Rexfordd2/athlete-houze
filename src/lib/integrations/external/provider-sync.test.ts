import { describe, expect, it } from "vitest";
import {
  fetchWhoopRecoveries,
  isoDurationMinutes,
  polarExercisesToObservations,
  whoopRecoveriesToObservations,
} from "./provider-sync";

describe("isoDurationMinutes", () => {
  it("reads ISO 8601 durations", () => {
    expect(isoDurationMinutes("PT1H30M")).toBe(90);
    expect(isoDurationMinutes("PT45M30S")).toBeCloseTo(45.5);
    expect(isoDurationMinutes("nope")).toBeNull();
  });
});

describe("Polar exercises", () => {
  it("maps one exercise to several signals and skips broken items", () => {
    const { observations, skipped } = polarExercisesToObservations([
      {
        id: "abc",
        start_time: "2026-12-01T07:00:00",
        start_time_utc_offset: -480,
        duration: "PT1H",
        calories: 600,
        sport: "RUNNING",
        heart_rate: { average: 145, maximum: 180 },
      },
      { id: "no-start" },
      "junk",
    ]);
    expect(skipped).toBe(2);
    expect(observations.map((o) => o.signalType).sort()).toEqual([
      "ext:polar.calories",
      "ext:polar.heart_rate_avg",
      "ext:polar.heart_rate_max",
      "ext:polar.session_minutes",
    ]);
    expect(observations[0].occurredAt).toBe("2026-12-01T15:00:00.000Z");
  });
});

describe("WHOOP recoveries", () => {
  const page = {
    records: [
      {
        cycle_id: 93845,
        created_at: "2026-12-10T11:25:44.774Z",
        score_state: "SCORED",
        score: { recovery_score: 44, resting_heart_rate: 64, hrv_rmssd_milli: 31.8 },
      },
      { cycle_id: 2, created_at: "2026-12-11T11:00:00Z", score_state: "PENDING_SCORE" },
    ],
    next_token: null,
  };

  it("keeps scored recoveries only", () => {
    const { observations, skipped } = whoopRecoveriesToObservations(page);
    expect(skipped).toBe(1);
    expect(observations).toHaveLength(3);
    expect(observations.every((o) => o.category === "recovery_wellness")).toBe(true);
    expect(observations[0].sourceRecordId).toBe("cycle-93845");
  });

  it("follows next_token and maps 401 to AUTH_EXPIRED", async () => {
    let calls = 0;
    const ok = await fetchWhoopRecoveries({
      accessToken: "t",
      fetchImpl: async (url) => {
        calls++;
        const next = calls === 1 ? "p2" : null;
        expect(calls === 2 ? url.includes("nextToken=p2") : true).toBe(true);
        return new Response(JSON.stringify({ ...page, next_token: next }), { status: 200 });
      },
    });
    expect(calls).toBe(2);
    expect(ok.ok && ok.observations.length).toBe(6);

    const expired = await fetchWhoopRecoveries({
      accessToken: "t",
      fetchImpl: async () => new Response("", { status: 401 }),
    });
    expect(expired).toEqual({ ok: false, errorCode: "AUTH_EXPIRED" });
  });
});
