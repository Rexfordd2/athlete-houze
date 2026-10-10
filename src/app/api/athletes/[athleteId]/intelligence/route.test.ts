/**
 * Intelligence API must map missing/inaccessible athletes to existence-hiding
 * 404. Previously, unauthorized audit inserts wrote request athlete IDs into a
 * FK column and failed for nonexistent athletes, leaking as HTTP 500.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const requireApiAthleteRead = vi.fn();
const assembleAthleteIntelligence = vi.fn();
const resolveAthleteIntelligenceTier = vi.fn();

vi.mock("@/lib/auth/api-guards", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/api-guards")>(
    "@/lib/auth/api-guards",
  );
  return {
    ...actual,
    requireApiAthleteRead: (...args: unknown[]) => requireApiAthleteRead(...args),
  };
});

vi.mock("@/lib/intelligence-spine", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/intelligence-spine")
  >("@/lib/intelligence-spine");
  return {
    ...actual,
    assembleAthleteIntelligence: (...args: unknown[]) =>
      assembleAthleteIntelligence(...args),
  };
});

vi.mock("@/lib/access/intelligence-tier-server", () => ({
  resolveAthleteIntelligenceTier: (...args: unknown[]) => resolveAthleteIntelligenceTier(...args),
}));

vi.mock("@/db/client", () => ({
  db: {},
}));

import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { GET } from "./route";

const NONEXISTENT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const UNAUTHORIZED = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const OWNED = "cccccccc-dddd-4eee-8fff-000000000001";

function ctx(athleteId: string) {
  return { params: Promise.resolve({ athleteId }) };
}

function req(athleteId: string, role?: string) {
  const url = new URL(
    `https://athletehouze.com/api/athletes/${athleteId}/intelligence`,
  );
  if (role) url.searchParams.set("role", role);
  return new Request(url);
}

describe("GET /api/athletes/[athleteId]/intelligence authorization mapping", () => {
  beforeEach(() => {
    requireApiAthleteRead.mockReset();
    assembleAthleteIntelligence.mockReset();
    resolveAthleteIntelligenceTier.mockReset();
    resolveAthleteIntelligenceTier.mockResolvedValue("premium");
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns indistinguishable 404 for a nonexistent athlete", async () => {
    requireApiAthleteRead.mockRejectedValue(new OwnershipAuthorizationError());
    const res = await GET(req(NONEXISTENT), ctx(NONEXISTENT));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ error: "Not found" });
    expect(JSON.stringify(body)).not.toMatch(/assemble|stack|sql|athlete/i);
    expect(assembleAthleteIntelligence).not.toHaveBeenCalled();
  });

  it("returns the same 404 shape for an unauthorized existing athlete", async () => {
    requireApiAthleteRead.mockRejectedValue(new OwnershipAuthorizationError());
    const missing = await GET(req(NONEXISTENT), ctx(NONEXISTENT));
    const denied = await GET(req(UNAUTHORIZED), ctx(UNAUTHORIZED));
    expect(missing.status).toBe(404);
    expect(denied.status).toBe(404);
    expect(await missing.json()).toEqual(await denied.json());
    expect(assembleAthleteIntelligence).not.toHaveBeenCalled();
  });

  it("returns the intelligence bundle for an authorized owned athlete", async () => {
    requireApiAthleteRead.mockResolvedValue(accessFor("athlete_self"));
    assembleAthleteIntelligence.mockResolvedValue(bundleFixture());

    const res = await GET(req(OWNED), ctx(OWNED));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.athleteId).toBe(OWNED);
    expect(body.displayName).toBe("Owned");
    expect(requireApiAthleteRead).toHaveBeenCalledWith(OWNED, "journey");
    expect(assembleAthleteIntelligence).toHaveBeenCalledOnce();
  });

  it("returns only a basic entitlement description for free accounts without assembling premium source data", async () => {
    requireApiAthleteRead.mockResolvedValue(accessFor("athlete_self"));
    resolveAthleteIntelligenceTier.mockResolvedValueOnce("basic");
    const res = await GET(req(OWNED, "administrator"), ctx(OWNED));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.json();
    expect(body).toEqual(expect.objectContaining({ athleteId: OWNED, tier: "basic", premiumAnalysisAvailable: false }));
    expect(JSON.stringify(body)).not.toMatch(/evt-nil|evt-perf|crossSystemInsights|sourceApps/);
    expect(assembleAthleteIntelligence).not.toHaveBeenCalled();
  });

  it("fails closed on entitlement lookup errors without assembling intelligence", async () => {
    requireApiAthleteRead.mockResolvedValue(accessFor("athlete_self"));
    resolveAthleteIntelligenceTier.mockRejectedValueOnce(new Error("private sql"));
    const res = await GET(req(OWNED), ctx(OWNED));
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain("private sql");
    expect(assembleAthleteIntelligence).not.toHaveBeenCalled();
  });

  it("keeps genuine assembly failures as controlled 500", async () => {
    requireApiAthleteRead.mockResolvedValue(accessFor("athlete_self"));
    assembleAthleteIntelligence.mockRejectedValue(
      new Error("spine graph exploded"),
    );

    const res = await GET(req(OWNED), ctx(OWNED));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: "Failed to assemble intelligence" });
    expect(JSON.stringify(body)).not.toContain("spine graph exploded");
    expect(JSON.stringify(body)).not.toMatch(/at .*\(.*:\d+:\d+\)/);
  });

  it("does not disclose identifiers or SQL detail on auth denial", async () => {
    requireApiAthleteRead.mockRejectedValue(
      Object.assign(new Error('insert into "ownership_audit_events" violates foreign key'), {
        name: "OwnershipAuthorizationError",
      }),
    );
    const res = await GET(req(NONEXISTENT), ctx(NONEXISTENT));
    const text = await res.text();
    expect(res.status).toBe(404);
    expect(text).toBe(JSON.stringify({ error: "Not found" }));
    expect(text).not.toContain(NONEXISTENT);
    expect(text).not.toContain("foreign key");
    expect(text).not.toContain("ownership_audit");
  });

  /*
   * `?role=` used to pick the projection, which let any authorized viewer read
   * another stakeholder's view. The role now comes from the stored
   * relationship, so the query param must have no effect at all.
   */
  it("ignores a requested role and projects from the stored relationship", async () => {
    requireApiAthleteRead.mockResolvedValue(accessFor("coach"));
    assembleAthleteIntelligence.mockResolvedValue(bundleFixture());

    const res = await GET(req(OWNED, "administrator"), ctx(OWNED));
    expect(res.status).toBe(200);
    expect(assembleAthleteIntelligence).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ viewerRole: "coach" }),
    );
    const body = await res.json();
    expect(body.projection.viewerRole).toBe("coach");
    expect(body.projection.diagnosticsIncluded).toBe(false);
  });

  it("withholds brand and NIL graph nodes plus diagnostics from a coach", async () => {
    requireApiAthleteRead.mockResolvedValue(accessFor("coach"));
    assembleAthleteIntelligence.mockResolvedValue(bundleFixture());

    const body = await (await GET(req(OWNED), ctx(OWNED))).json();
    const nodeIds = body.graph.nodes.map((node: { id: string }) => node.id);
    expect(nodeIds).toContain("movement_performance");
    expect(nodeIds).not.toContain("nil_readiness");
    expect(nodeIds).not.toContain("brand_portfolio");
    expect(body.projection.withheldGraphNodeCount).toBe(2);

    const eventTypes = body.reports.map((r: { eventType: string }) => r.eventType);
    expect(eventTypes).not.toContain("nil.readiness.updated");
    expect(JSON.stringify(body)).not.toContain("evt-nil");

    expect(body.connectivity).toEqual([]);
    expect(body.sync).toEqual([]);
    expect(body.reports[0].identityStatus).toBe("not_disclosed");
    expect(body.briefs.map((b: { role: string }) => b.role)).toEqual(["coach"]);
  });

  it("keeps diagnostics for an operator with operator_only read scope", async () => {
    requireApiAthleteRead.mockResolvedValue(accessFor("authorized_operator"));
    assembleAthleteIntelligence.mockResolvedValue(bundleFixture());

    const body = await (await GET(req(OWNED), ctx(OWNED))).json();
    expect(body.projection.viewerRole).toBe("administrator");
    expect(body.projection.diagnosticsIncluded).toBe(true);
    expect(body.connectivity).toHaveLength(1);
    expect(body.reports[0].identityStatus).toBe("matched");
  });
});

function accessFor(relationshipType: string) {
  return {
    user: { id: "user-1" },
    relationship: { athleteId: OWNED, relationshipType },
    effectiveScope: {
      read:
        relationshipType === "authorized_operator"
          ? ["journey", "operator_only"]
          : ["journey"],
      write: [],
    },
  };
}

function bundleFixture() {
  return {
    athleteId: OWNED,
    displayName: "Owned",
    evidenceVersion: "v0",
    reports: [
      {
        eventId: "evt-perf",
        eventType: "performance.session.completed",
        sourceApp: "vanta",
        occurredAt: "2026-01-01T00:00:00.000Z",
        identityStatus: "matched",
      },
      {
        eventId: "evt-nil",
        eventType: "nil.readiness.updated",
        sourceApp: "nil_roster",
        occurredAt: "2026-01-02T00:00:00.000Z",
        identityStatus: "matched",
      },
    ],
    sync: [{ sourceApp: "vanta", lastSuccessAt: null, reportCount: 1, stale: false }],
    connectivity: [
      {
        sourceApp: "vanta",
        label: "Vanta",
        status: "Available now",
        reason: "",
        reportCount: 1,
        lastSuccessAt: null,
        stale: false,
      },
    ],
    nilRosterConnection: {
      sourceApp: "nil_roster",
      status: "not_connected",
      enrollmentKind: "none",
      externalAthleteId: null,
      consentedAt: null,
      backfillConsentedAt: null,
      lastSyncAt: null,
      disconnectedAt: null,
      linkedReportCount: 0,
      productionReportCount: 0,
      canaryReportCount: 0,
      reason: "fixture",
    },
    vantaConnection: {
      sourceApp: "vanta",
      status: "not_connected",
      enrollmentKind: "none",
      externalAthleteId: null,
      consentedAt: null,
      disconnectedAt: null,
      reason: "fixture",
    },
    graph: {
      nodes: [
        { id: "movement_performance", sourceApps: ["vanta"], evidenceEventIds: ["evt-perf"] },
        { id: "recruiting_signal", sourceApps: [], evidenceEventIds: [] },
        { id: "nil_readiness", sourceApps: ["nil_roster"], evidenceEventIds: ["evt-nil"] },
        { id: "brand_portfolio", sourceApps: ["nil_roster"], evidenceEventIds: ["evt-nil"] },
      ],
      totalEvidence: 2,
      sourceApps: ["vanta", "nil_roster"],
      lastUpdatedAt: null,
    },
    passport: { fields: [], readinessIndicators: [] },
    momentum: { overall: { status: "insufficient" }, dimensions: {} },
    autopilot: {
      actions: [{ id: "a1", linkedEvidenceEventIds: ["evt-perf", "evt-nil"] }],
      notes: [],
    },
    briefs: [
      { role: "coach", evidenceEventIds: ["evt-perf", "evt-nil"] },
      { role: "administrator", evidenceEventIds: ["evt-nil"] },
    ],
    ai: { used: false, fallbackReason: "no provider", stale: false },
    computation: { lastSuccessfulAt: "2026-01-02T00:00:00.000Z", lastFailedAt: null },
    states: { empty: false, partial: false },
  };
}
