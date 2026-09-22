import { describe, expect, it } from "vitest";
import type { AppReportRow } from "@/db/schema";
import {
  analyzeCrossSource,
  buildAthleteGraphFromReports,
  buildAutopilotFromIntelligence,
  computeSpineMomentum,
  evidenceVersionFromReports,
  gamespeedRoundFixture,
  mergeIntelligenceIntoAutopilot,
  vantaAssessmentFixture,
  validateAppReport,
} from "@/lib/intelligence-spine";
import {
  buildIntegrationInventory,
  extractSignalsFromReports,
  INTEGRATION_REGISTRY,
  signalIdentityKey,
  upsertSignals,
} from "@/lib/integrations";
import {
  entitlementsFromSubscription,
  hasEntitlement,
  LIVE_BILLING_ENABLED,
  requireEntitlement,
  resolveEntitlements,
  EntitlementDeniedError,
} from "@/lib/access";
import {
  aggregateCampusIntelligence,
  canCampusViewerReadAthlete,
} from "@/lib/campus";

const ATHLETE_A = "00000000-0000-4000-8000-000000000001";
const ATHLETE_B = "00000000-0000-4000-8000-000000000002";
const ORG_A = "org-aaa";

function asRow(
  input: ReturnType<typeof vantaAssessmentFixture>,
  overrides?: Partial<AppReportRow>,
): AppReportRow {
  return {
    id: overrides?.id ?? "r0000000-0000-4000-8000-000000000001",
    schemaVersion: input.schemaVersion,
    eventId: input.eventId,
    eventType: input.eventType,
    sourceApp: input.sourceApp,
    sourceEnvironment: input.sourceEnvironment,
    externalAthleteId: input.externalAthleteId,
    athleteId: input.athleteId ?? ATHLETE_A,
    identityStatus: "linked",
    occurredAt: new Date(input.occurredAt),
    reportedAt: new Date(input.reportedAt),
    idempotencyKey: input.idempotencyKey,
    payload: input.payload as Record<string, unknown>,
    units: input.units,
    provenance: input.provenance as Record<string, unknown>,
    confidence: input.confidence as Record<string, unknown>,
    consent: input.consent as Record<string, unknown>,
    rawBodyHash: "abc",
    processingStatus: "accepted",
    createdAt: new Date(),
    ...overrides,
  };
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function connectedInventory() {
  return buildIntegrationInventory({
    connectivity: [
      {
        sourceApp: "vanta",
        status: "Connected",
        reportCount: 2,
        lastSuccessAt: daysAgo(1),
        stale: false,
        reason: "Linked reports present for this athlete.",
      },
      {
        sourceApp: "gamespeed",
        status: "Connected",
        reportCount: 2,
        lastSuccessAt: daysAgo(1),
        stale: false,
        reason: "Linked reports present for this athlete.",
      },
      {
        sourceApp: "nil_roster",
        status: "Connected",
        reportCount: 1,
        lastSuccessAt: daysAgo(1),
        stale: false,
        reason: "Consented NIL Roster account is linked.",
      },
    ],
  });
}

function multiSourceReports(): AppReportRow[] {
  const older = daysAgo(10);
  const newer = daysAgo(1);
  return [
    asRow(
      vantaAssessmentFixture({
        eventId: "vanta-evt-velocity-001",
        idempotencyKey: "vanta:velocity:001",
        occurredAt: older,
        reportedAt: older,
        payload: {
          title: "Vanta block",
          summary: "Acceleration session",
          measurements: [{ name: "peakVelocity", value: 7.2, unit: "m/s" }],
          metrics: { peakVelocity: 7.2, overallScore: 78 },
        },
      }),
      { id: "rv1" },
    ),
    asRow(
      vantaAssessmentFixture({
        eventId: "vanta-evt-velocity-002",
        idempotencyKey: "vanta:velocity:002",
        occurredAt: newer,
        reportedAt: newer,
        payload: {
          title: "Vanta block",
          summary: "Acceleration session",
          measurements: [{ name: "peakVelocity", value: 7.2, unit: "m/s" }],
          metrics: { peakVelocity: 7.2, overallScore: 78 },
        },
      }),
      { id: "rv2" },
    ),
    asRow(
      gamespeedRoundFixture({
        eventId: "gamespeed-evt-round-010",
        idempotencyKey: "gamespeed:round:010",
        athleteId: ATHLETE_A,
        occurredAt: older,
        reportedAt: older,
        payload: {
          title: "GameSpeed round",
          summary: "Practice round",
          metrics: { score: 70, accuracy: 0.8 },
          attributes: { client_round_id: "round-010" },
        },
        provenance: {
          sourceReferences: [{ type: "gamespeed_round", id: "round-010" }],
          sourceRecordId: "round-010",
        },
      }),
      { id: "rg1" },
    ),
    asRow(
      gamespeedRoundFixture({
        eventId: "gamespeed-evt-round-011",
        idempotencyKey: "gamespeed:round:011",
        athleteId: ATHLETE_A,
        occurredAt: newer,
        reportedAt: newer,
        payload: {
          title: "GameSpeed round",
          summary: "Practice round",
          metrics: { score: 88, accuracy: 0.93 },
          attributes: { client_round_id: "round-011" },
        },
        provenance: {
          sourceReferences: [{ type: "gamespeed_round", id: "round-011" }],
          sourceRecordId: "round-011",
        },
      }),
      { id: "rg2" },
    ),
    asRow(
      vantaAssessmentFixture({
        eventId: "nil-evt-interest-001",
        eventType: "recruiting.interest.updated",
        sourceApp: "nil_roster",
        idempotencyKey: "nil:interest:001",
        occurredAt: newer,
        reportedAt: newer,
        payload: {
          title: "Recruiting interest",
          summary: "Target interest recorded",
        },
      }),
      { id: "rn1" },
    ),
  ];
}

describe("Test A — integration / normalization", () => {
  it("associates Vanta ingest with the athlete, stores provenance, and normalizes signals", () => {
    const input = vantaAssessmentFixture({ athleteId: ATHLETE_A });
    expect(validateAppReport(input).ok).toBe(true);
    const row = asRow(input);
    expect(row.athleteId).toBe(ATHLETE_A);
    const signals = extractSignalsFromReports([row]);
    expect(signals.length).toBeGreaterThan(0);
    expect(signals.every((s) => s.athleteId === ATHLETE_A)).toBe(true);
    expect(signals.every((s) => s.source === "vanta")).toBe(true);
    expect(signals.every((s) => s.eventId === input.eventId)).toBe(true);
    expect(signals.every((s) => s.timestamp === row.occurredAt.toISOString())).toBe(
      true,
    );
    const graph = buildAthleteGraphFromReports([row]);
    expect(graph.nodes.find((n) => n.id === "movement_performance")?.evidenceCount).toBeGreaterThan(
      0,
    );
  });
});

describe("Test B — multi-source graph", () => {
  it("projects Vanta and GameSpeed without schema collisions", () => {
    const reports = multiSourceReports();
    const graph = buildAthleteGraphFromReports(reports);
    const vanta = graph.nodes.find((n) => n.id === "movement_performance");
    const gamespeed = graph.nodes.find((n) => n.id === "cognitive_gamespeed");
    expect(vanta?.sourceApps).toEqual(["vanta"]);
    expect(gamespeed?.sourceApps).toEqual(["gamespeed"]);
    expect(vanta?.evidenceEventIds.some((id) => id.startsWith("gamespeed"))).toBe(
      false,
    );
    expect(gamespeed?.evidenceEventIds.some((id) => id.startsWith("vanta"))).toBe(
      false,
    );
  });
});

describe("Test C — intelligence consumes the graph and cites evidence", () => {
  it("synthesizes across GameSpeed, Vanta, and recruiting without fabricating facts", () => {
    const reports = multiSourceReports();
    const graph = buildAthleteGraphFromReports(reports);
    const momentum = computeSpineMomentum(reports);
    const analysis = analyzeCrossSource({
      reports,
      graph,
      momentum,
      integrations: connectedInventory(),
      evidenceVersion: evidenceVersionFromReports(reports),
      recruiting: { targetCount: 3, valuedTraits: [] },
    });
    expect(analysis.crossSystemInsights.length).toBeGreaterThan(0);
    const insight = analysis.crossSystemInsights[0]!;
    expect(insight.evidence.length).toBeGreaterThan(1);
    expect(insight.sources).toEqual(expect.arrayContaining(["gamespeed", "vanta"]));
    expect(insight.body.toLowerCase()).not.toMatch(
      /guaranteed|diagnosed|scholarship/,
    );
    expect(analysis.dataAdequacy).not.toBe("insufficient");
  });

  it("treats missing and stale sources as gaps rather than poor metrics", () => {
    const stale = daysAgo(40);
    const reports = [
      asRow(
        vantaAssessmentFixture({
          eventId: "vanta-stale-001",
          idempotencyKey: "vanta:stale:001",
          occurredAt: stale,
          reportedAt: stale,
        }),
      ),
    ];
    const analysis = analyzeCrossSource({
      reports,
      graph: buildAthleteGraphFromReports(reports),
      momentum: computeSpineMomentum(reports),
      integrations: buildIntegrationInventory({
        connectivity: [
          {
            sourceApp: "vanta",
            status: "Connected",
            reportCount: 1,
            lastSuccessAt: stale,
            stale: true,
            reason: "Freshest linked report is older than the stale window.",
          },
          {
            sourceApp: "gamespeed",
            status: "Not connected",
            reportCount: 0,
            lastSuccessAt: null,
            stale: true,
            reason: "No linked GameSpeed report.",
          },
        ],
      }),
      evidenceVersion: "v-stale",
    });
    expect(analysis.dataAdequacy).toBe("stale");
    expect(analysis.risks.some((r) => r.freshness === "no_data")).toBe(true);
    expect(JSON.stringify(analysis)).not.toMatch(/score is 0/);
  });
});

describe("Test D — next best action", () => {
  it("turns a cross-source insight into an Autopilot proposal with rationale and evidence", () => {
    const reports = multiSourceReports();
    const analysis = analyzeCrossSource({
      reports,
      graph: buildAthleteGraphFromReports(reports),
      momentum: computeSpineMomentum(reports),
      integrations: connectedInventory(),
      evidenceVersion: evidenceVersionFromReports(reports),
      recruiting: { targetCount: 2, valuedTraits: [] },
    });
    expect(analysis.nextBestActions.length).toBeGreaterThan(0);
    const nba = analysis.nextBestActions.find((a) => a.id === "nba-first-step");
    expect(nba).toBeTruthy();
    expect(nba!.why.length).toBeGreaterThan(20);
    expect(nba!.evidence.length).toBeGreaterThan(0);
    expect(nba!.humanApprovalRequired).toBe(true);
    const autopilot = mergeIntelligenceIntoAutopilot({
      analysis,
      fallback: buildAutopilotFromIntelligence({
        reports,
        graph: buildAthleteGraphFromReports(reports),
        momentum: computeSpineMomentum(reports),
      }),
    });
    expect(autopilot.actions.some((a) => a.id.startsWith("intel:"))).toBe(true);
    expect(autopilot.notes.some((n) => /human-approved/i.test(n))).toBe(true);
  });
});

describe("Test E — entitlements", () => {
  it("gates protected capabilities by plan instead of UI checks", () => {
    const free = resolveEntitlements({
      grants: [
        {
          subjectType: "user",
          subjectId: "u-free",
          planCode: "free",
          status: "active",
          source: "subscription",
        },
      ],
    });
    const paid = resolveEntitlements({
      grants: [
        {
          subjectType: "user",
          subjectId: "u-paid",
          planCode: "individual",
          status: "active",
          source: "subscription",
        },
      ],
    });
    const premium = resolveEntitlements({
      grants: [
        {
          subjectType: "user",
          subjectId: "u-prem",
          planCode: "premium",
          status: "active",
          source: "subscription",
        },
      ],
    });
    const campus = resolveEntitlements({
      grants: [
        {
          subjectType: "organization",
          subjectId: ORG_A,
          planCode: "campus",
          status: "active",
          source: "subscription",
        },
      ],
    });
    const unauthorized = resolveEntitlements({ grants: [] });

    expect(hasEntitlement(free, "intelligence.cross_source")).toBe(false);
    expect(hasEntitlement(paid, "intelligence.cross_source")).toBe(true);
    expect(hasEntitlement(premium, "intelligence.advanced")).toBe(true);
    expect(hasEntitlement(campus, "campus.intelligence")).toBe(true);
    expect(hasEntitlement(unauthorized, "athlete_graph.basic")).toBe(false);
    expect(() => requireEntitlement(unauthorized, "campus.dashboard")).toThrow(
      EntitlementDeniedError,
    );
    expect(hasEntitlement(free, "campus.dashboard")).toBe(false);
  });
});

describe("Test F — payment state to access", () => {
  it("maps sandbox subscription state to entitlements without charging", () => {
    expect(LIVE_BILLING_ENABLED).toBe(false);
    const active = entitlementsFromSubscription({
      provider: "stripe",
      providerSubscriptionId: "sub_sandbox_individual",
      status: "active",
      planCode: "individual",
      subjectType: "user",
      subjectId: "u-paid",
    });
    expect(active.access).toBe("granted");
    expect(active.entitlements).toContain("intelligence.cross_source");

    const canceled = entitlementsFromSubscription({
      provider: "stripe",
      providerSubscriptionId: "sub_sandbox_canceled",
      status: "canceled",
      planCode: "individual",
      subjectType: "user",
      subjectId: "u-paid",
    });
    expect(canceled.access).toBe("revoked");
    expect(canceled.planCode).toBe("free");

    const liveIgnored = entitlementsFromSubscription({
      provider: "stripe",
      providerSubscriptionId: "live_should_not_grant",
      status: "active",
      planCode: "premium",
      subjectType: "user",
      subjectId: "u-paid",
    });
    expect(liveIgnored.access).toBe("revoked");
  });
});

describe("Test G — isolation", () => {
  it("never lets user A or org A read athlete B / org B", () => {
    expect(
      canCampusViewerReadAthlete({
        membership: {
          organizationId: ORG_A,
          userId: "staff-a",
          role: "staff",
          status: "active",
        },
        authorization: {
          athleteId: ATHLETE_A,
          userId: "staff-a",
          organizationId: ORG_A,
        },
        athleteId: ATHLETE_B,
      }),
    ).toBe(false);

    expect(
      canCampusViewerReadAthlete({
        membership: {
          organizationId: ORG_A,
          userId: "staff-a",
          role: "staff",
          status: "active",
        },
        authorization: null,
        athleteId: ATHLETE_A,
      }),
    ).toBe(false);

    const rollup = aggregateCampusIntelligence({
      organizationId: ORG_A,
      authorized: [{ dataAdequacy: "partial", riskTitles: ["No GameSpeed"] }],
      unauthorizedCount: 4,
    });
    expect(JSON.stringify(rollup)).not.toContain(ATHLETE_B);
    expect(rollup.withheldAthleteCount).toBe(4);
    expect(rollup.authorizedAthleteCount).toBe(1);
  });
});

describe("Test H — sync failure", () => {
  it("represents expired or failed connections as disconnected / error, not current proof", () => {
    const inventory = buildIntegrationInventory({
      connectivity: [
        {
          sourceApp: "vanta",
          status: "Not connected",
          reportCount: 0,
          lastSuccessAt: null,
          stale: true,
          reason: "Authorization expired at the source.",
        },
      ],
    });
    const vanta = inventory.find((i) => i.source === "vanta")!;
    expect(vanta.lifecycle).toBe("disconnected");
    expect(vanta.currentStatus).toBe("Not connected");
    const analysis = analyzeCrossSource({
      reports: [],
      graph: buildAthleteGraphFromReports([]),
      momentum: computeSpineMomentum([]),
      integrations: inventory,
      evidenceVersion: "empty",
    });
    expect(analysis.dataAdequacy).toBe("insufficient");
    expect(analysis.currentState.some((s) => /not current evidence/i.test(`${s.title} ${s.body}`))).toBe(
      true,
    );
  });
});

describe("Test I — resync idempotency", () => {
  it("repeated extraction of the same provider event does not duplicate signals", () => {
    const reports = multiSourceReports();
    const first = upsertSignals([], extractSignalsFromReports(reports));
    const second = upsertSignals(first, extractSignalsFromReports(reports));
    expect(second.length).toBe(first.length);
    const keys = second.map((s) => s.identityKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(
      signalIdentityKey({
        athleteId: ATHLETE_A,
        source: "vanta",
        sourceRecordId: "x",
        signalType: "vanta.peakVelocity",
      }),
    ).toBe(`${ATHLETE_A}|vanta|x|vanta.peakVelocity|1`);
  });
});

describe("Test J — regression of existing Intelligence Spine", () => {
  it("keeps the ingest contract, Vanta graph node, and Autopilot human-approval guardrails", () => {
    expect(validateAppReport(vantaAssessmentFixture()).ok).toBe(true);
    expect(validateAppReport(gamespeedRoundFixture()).ok).toBe(true);
    const graph = buildAthleteGraphFromReports([
      asRow(vantaAssessmentFixture()),
    ]);
    expect(graph.nodes.some((n) => n.id === "movement_performance")).toBe(true);
    const autopilot = buildAutopilotFromIntelligence({
      reports: [],
      graph,
      momentum: computeSpineMomentum([]),
    });
    expect(autopilot.notes.some((n) => /human approval/i.test(n))).toBe(true);
    expect(INTEGRATION_REGISTRY.find((i) => i.provider === "nil_base")?.status).toBe(
      "planned",
    );
    expect(
      INTEGRATION_REGISTRY.find((i) => i.provider === "athlete_ledger")?.status,
    ).toBe("absent");
  });
});
