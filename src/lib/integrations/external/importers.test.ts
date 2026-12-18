import { describe, expect, it } from "vitest";
import { importExternalFile } from "./importers";

describe("OVR velocity export", () => {
  const csv = [
    "Date,Exercise,Set,Reps,Load (kg),Mean Velocity (m/s),Peak Velocity (m/s)",
    "2026-11-02,Back Squat,1,5,100,0.72,1.10",
    "2026-11-02,Back Squat,2,5,110,0.65,1.01",
    "bad-date,Back Squat,3,5,120,0.6,0.9",
  ].join("\n");

  it("turns each set into per-metric observations", () => {
    const result = importExternalFile({ provider: "ovr", kind: "vbt_sets", text: csv });
    expect(result.ok).toBe(true);
    expect(result.rowsRead).toBe(3);
    expect(result.rowsUsed).toBe(2);
    expect(result.skipped).toHaveLength(1);
    const types = new Set(result.observations.map((o) => o.signalType));
    expect(types).toContain("ext:ovr.back_squat.mean_velocity");
    expect(types).toContain("ext:ovr.back_squat.load");
    const mv = result.observations.find((o) => o.signalType === "ext:ovr.back_squat.mean_velocity");
    expect(mv?.value).toBe(0.72);
    expect(mv?.units).toBe("m/s");
  });

  it("gives the same record ids when the same rows come again", () => {
    const a = importExternalFile({ provider: "ovr", kind: "vbt_sets", text: csv });
    const b = importExternalFile({ provider: "ovr", kind: "vbt_sets", text: csv });
    expect(a.observations.map((o) => o.sourceRecordId)).toEqual(b.observations.map((o) => o.sourceRecordId));
  });
});

describe("season stats", () => {
  it("dates season-only rows and ignores athlete name columns", () => {
    const result = importExternalFile({
      provider: "maxpreps",
      kind: "season_stats",
      text: "Season,Athlete,Points,Rebounds\n2025-26,J Smith,18.5,7\n",
    });
    expect(result.ok).toBe(true);
    expect(result.ignoredColumns.length).toBeGreaterThan(0);
    expect(result.observations.length).toBeGreaterThanOrEqual(2);
    expect(result.observations[0].occurredAt.startsWith("2026-06-30")).toBe(true);
  });
});

describe("NIL deals", () => {
  it("never keeps deal amounts", () => {
    const result = importExternalFile({
      provider: "opendorse",
      kind: "nil_deals",
      text: "Date,Brand,Amount,Status\n2026-10-01,Local Gym,$500,Completed\n",
    });
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result.observations)).not.toContain("500");
    expect(result.warnings.join(" ").toLowerCase()).toContain("amount");
  });
});

describe("guards", () => {
  it("refuses apps and kinds that don't take files", () => {
    expect(importExternalFile({ provider: "whoop", kind: "metric_rows", text: "a\n1" }).ok).toBe(false);
    expect(importExternalFile({ provider: "ovr", kind: "nil_deals", text: "a\n1" }).ok).toBe(false);
    expect(importExternalFile({ provider: "nope", kind: "metric_rows", text: "a\n1" }).ok).toBe(false);
  });

  it("refuses an empty file", () => {
    expect(importExternalFile({ provider: "ovr", kind: "vbt_sets", text: "Date,Exercise\n" }).ok).toBe(false);
  });
});
