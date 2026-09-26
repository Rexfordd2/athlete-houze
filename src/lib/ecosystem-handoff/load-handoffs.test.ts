/**
 * The two reads behind a handoff plan run concurrently. These assertions pin
 * the two properties that change could plausibly have broken: the connection
 * status an athlete is shown, and fail-closed behaviour when a read rejects.
 *
 * `load-handoffs.ts` is `server-only` and takes a live `DbExecutor`, so the
 * concurrent composition is reproduced here against fakes rather than mocking a
 * database. The structural assertions at the bottom keep this in step with the
 * real module: if it stops using `Promise.all`, or stops swallowing a pairing
 * failure, these fail.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildSourceConnectivity } from "@/lib/intelligence-spine/connectivity";
import { buildEcosystemHandoffs } from "./build-handoffs";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

type NilView = {
  status: string;
  enrollmentKind?: "none" | "canary" | "production";
  consentedAt?: string | null;
  lastSyncAt?: string | null;
  productionReportCount?: number;
  canaryReportCount?: number;
};

/** The real module's composition, with the two reads injected. */
async function composePlan(opts: {
  listReports: () => Promise<Array<{ sourceApp: string }>>;
  loadNil: () => Promise<NilView>;
}) {
  const [reports, nilConnection] = await Promise.all([
    opts.listReports(),
    opts.loadNil().catch(() => null),
  ]);

  const apps = ["vanta", "nil_roster", "athlete_houze", "gamespeed"] as const;
  const sync = apps.map((sourceApp) => {
    const count = reports.filter((r) => r.sourceApp === sourceApp).length;
    return {
      sourceApp,
      reportCount: count,
      lastSuccessAt: count > 0 ? "2026-09-20T00:00:00.000Z" : null,
      stale: false,
    };
  });

  const connectivity = buildSourceConnectivity({
    sync,
    credentialsConfigured: true,
    nilRosterConfigured: true,
    connections: nilConnection
      ? [{ sourceApp: "nil_roster", ...nilConnection }]
      : [],
  });

  return buildEcosystemHandoffs({
    connectivity,
    launchUrls: {},
    nilRoster: nilConnection
      ? {
          status: nilConnection.status,
          productionReportCount: nilConnection.productionReportCount,
        }
      : null,
  });
}

const CONNECTED_NIL: NilView = {
  status: "connected",
  enrollmentKind: "production",
  consentedAt: "2026-09-01T00:00:00.000Z",
  productionReportCount: 3,
};

describe("concurrent reads cannot change connection status", () => {
  it("produces the identical plan whichever read settles first", async () => {
    const reportRows = [{ sourceApp: "nil_roster" }, { sourceApp: "nil_roster" }];

    const reportsFirst = await composePlan({
      listReports: async () => reportRows,
      loadNil: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return CONNECTED_NIL;
      },
    });
    const pairingFirst = await composePlan({
      listReports: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return reportRows;
      },
      loadNil: async () => CONNECTED_NIL,
    });

    expect(reportsFirst).toEqual(pairingFirst);
    const nil = reportsFirst.handoffs.find((h) => h.provider === "nil_roster")!;
    expect(nil.connectionStatus).toBe("connected");
  });

  it("still reports Not connected for an athlete with nothing linked", async () => {
    const plan = await composePlan({
      listReports: async () => [],
      loadNil: async () => ({ status: "none" }),
    });
    const gamespeed = plan.handoffs.find((h) => h.provider === "gamespeed")!;
    expect(gamespeed.connectionStatus).toBe("not_connected");
    expect(plan.handoffs.some((h) => h.provider === "nil_roster")).toBe(false);
  });
});

describe("failure stays fail-closed", () => {
  it("swallows a pairing failure into an unconnected NIL Roster, not a card", async () => {
    const plan = await composePlan({
      listReports: async () => [],
      loadNil: async () => {
        throw new Error("pairing read failed");
      },
    });
    // No card, and certainly not a Connected one.
    expect(plan.handoffs.some((h) => h.provider === "nil_roster")).toBe(false);
    expect(
      plan.suppressed.find((item) => item.provider === "nil_roster")?.reason,
    ).toBe("no_pairing");
    expect(plan.handoffs.every((h) => h.connectionStatus !== "connected")).toBe(true);
  });

  it("propagates a reports failure rather than assuming a status", async () => {
    await expect(
      composePlan({
        listReports: async () => {
          throw new Error("reports read failed");
        },
        loadNil: async () => CONNECTED_NIL,
      }),
    ).rejects.toThrow(/reports read failed/);
  });

  it("leaves no unhandled rejection when the reports read fails first", async () => {
    // The pairing promise is already in flight when reports rejects. Its
    // `.catch` must keep that settled, or Node reports an unhandled rejection.
    const rejections: unknown[] = [];
    const onUnhandled = (reason: unknown) => rejections.push(reason);
    process.on("unhandledRejection", onUnhandled);
    try {
      await composePlan({
        listReports: async () => {
          throw new Error("reports read failed");
        },
        loadNil: async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          throw new Error("pairing read failed too");
        },
      }).catch(() => null);
      await new Promise((resolve) => setTimeout(resolve, 40));
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
    expect(rejections).toEqual([]);
  });
});

describe("the real loader keeps these properties", () => {
  const source = read("src/lib/ecosystem-handoff/load-handoffs.ts");

  it("runs the two independent reads concurrently", () => {
    expect(source).toMatch(/await Promise\.all\(\[/);
    expect(source).toMatch(/listReportsForAthlete\(db, athleteId\)/);
    expect(source).toMatch(/loadNilRosterConnectionView\(db, athleteId\)\.catch\(/);
  });

  it("keeps a pairing failure non-fatal and a reports failure propagating", () => {
    // Only the pairing read is caught here; reports must reach the caller.
    expect(source).not.toMatch(/listReportsForAthlete\([^)]*\)\.catch\(/);
  });

  it("introduces no cross-request cache of private athlete data", () => {
    expect(source).not.toMatch(/\bunstable_cache\b|\brevalidate\b|\bcache\(/);
    expect(source).not.toMatch(/globalThis\.|new Map\(|new WeakMap\(/);
  });
});
