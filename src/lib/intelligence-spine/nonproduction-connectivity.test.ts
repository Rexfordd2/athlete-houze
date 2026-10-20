import { describe, expect, it } from "vitest";
import type { AppReportRow } from "@/db/schema";
import { buildSyncStatus } from "./assemble";
import { buildSourceConnectivity, isLiveSourceDelivery } from "./connectivity";
import { classifyNilReportEnrollment } from "./nil-roster-connect";

function report(overrides: Partial<AppReportRow>): AppReportRow {
  return {
    id: crypto.randomUUID(),
    sourceApp: "vanta",
    sourceEnvironment: "production",
    externalAthleteId: "vanta-athlete-1",
    athleteId: "00000000-0000-4000-8000-000000000001",
    identityStatus: "linked",
    eventId: crypto.randomUUID(),
    eventType: "performance.assessment.completed",
    occurredAt: new Date(),
    payload: { metrics: {}, attributes: {} },
    ...overrides,
  } as AppReportRow;
}

function statusFor(sourceApp: string, reports: AppReportRow[]) {
  return buildSourceConnectivity({
    sync: buildSyncStatus(reports),
    credentialsConfigured: true,
    nilRosterConfigured: true,
  }).find((c) => c.sourceApp === sourceApp)!;
}

describe("nonproduction and synthetic deliveries never mark a source Connected", () => {
  it.each(["local", "test", "staging", "preview"])("a %s sender's linked report is evidence, not a connection", (env) => {
    for (const sourceApp of ["vanta", "gamespeed"] as const) {
      const row = statusFor(sourceApp, [report({ sourceApp, sourceEnvironment: env })]);
      expect(row.status).toBe("Not connected");
      expect(row.reportCount).toBe(1);
      expect(row.reason).toMatch(/nonproduction or synthetic sender/);
      expect(row.reason).toMatch(/^1 test delivery received, latest \d{4}-\d{2}-\d{2}\./);
    }
  });

  it("a production report flagged synthetic_test_data is not a connection", () => {
    const row = statusFor("vanta", [
      report({ payload: { attributes: { synthetic_test_data: true } } }),
    ]);
    expect(row.status).toBe("Not connected");
  });

  it("a production, non-synthetic delivery still marks the source Connected", () => {
    expect(statusFor("vanta", [report({})]).status).toBe("Connected");
    expect(statusFor("gamespeed", [report({ sourceApp: "gamespeed" })]).status).toBe("Connected");
  });

  it("counts and dates Connected from the live deliveries only", () => {
    const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const row = statusFor("vanta", [
      report({ sourceEnvironment: "preview", occurredAt: new Date() }),
      report({ occurredAt: old }),
    ]);
    expect(row.status).toBe("Connected");
    expect(row.reportCount).toBe(1);
    expect(row.lastSuccessAt).toBe(old.toISOString());
    expect(row.stale).toBe(true);
  });

  it("fails closed when a caller supplies no live count", () => {
    const row = buildSourceConnectivity({
      sync: [{ sourceApp: "vanta", reportCount: 3, lastSuccessAt: new Date().toISOString(), stale: false }],
      credentialsConfigured: true,
    }).find((c) => c.sourceApp === "vanta")!;
    expect(row.status).toBe("Not connected");
  });

  it("classifies a nonproduction NIL Roster delivery as canary, never production enrollment", () => {
    const base = { externalAthleteId: "nilr-athlete-1", payload: {} };
    expect(classifyNilReportEnrollment({ ...base, sourceEnvironment: "preview" })).toBe("canary");
    expect(classifyNilReportEnrollment({ ...base, sourceEnvironment: "test" })).toBe("canary");
    expect(classifyNilReportEnrollment({ ...base, sourceEnvironment: "production" })).toBe("production");
  });

  it("isLiveSourceDelivery requires the production environment", () => {
    expect(isLiveSourceDelivery({ sourceEnvironment: "production", payload: {} })).toBe(true);
    expect(isLiveSourceDelivery({ sourceEnvironment: "staging", payload: {} })).toBe(false);
    expect(isLiveSourceDelivery({ sourceEnvironment: null, payload: {} })).toBe(false);
  });
});
