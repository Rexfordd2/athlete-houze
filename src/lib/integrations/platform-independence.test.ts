/**
 * Architecture independence: Athlete Graph, Intelligence, Integrations,
 * Access, and Campus Access are Athlete Houze platform modules. They must
 * function without Recruit FitMap data or FitMap imports.
 *
 * Recruit FitMap is a recruiting-domain adapter that may *feed* canonical
 * AthleteSignals. It does not own Graph or Intelligence.
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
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
} from "@/lib/intelligence-spine";
import {
  buildIntegrationInventory,
  extractSignalsFromReports,
  upsertSignals,
} from "@/lib/integrations";
import {
  fitMapSignalsFromSnapshot,
  recruitingHintsFromFitMapSignals,
} from "@/lib/fitmap/athlete-signal-adapter";
import { resolveEntitlements, hasEntitlement } from "@/lib/access";
import {
  aggregateCampusIntelligence,
  canCampusViewerReadAthlete,
} from "@/lib/campus";

const ATHLETE_NO_FITMAP = "00000000-0000-4000-8000-0000000000aa";
const ROOT = process.cwd();

const CORE_MODULES = [
  "src/lib/integrations/index.ts",
  "src/lib/integrations/registry.ts",
  "src/lib/integrations/signals.ts",
  "src/lib/integrations/inventory.ts",
  "src/lib/integrations/persist.ts",
  "src/lib/integrations/freshness.ts",
  "src/lib/access/index.ts",
  "src/lib/access/catalog.ts",
  "src/lib/access/resolve.ts",
  "src/lib/access/billing.ts",
  "src/lib/access/store.ts",
  "src/lib/campus/index.ts",
  "src/lib/campus/authorization.ts",
  "src/lib/athlete-graph/load-graph-sources.ts",
  "src/lib/athlete-graph/graph-tabs.ts",
  "src/lib/intelligence-spine/graph.ts",
  "src/lib/intelligence-spine/cross-source.ts",
  "src/lib/intelligence-spine/promote-actions.ts",
  "src/lib/intelligence-spine/assemble.ts",
  "src/app/dashboard/athlete-graph/page.tsx",
  "src/app/dashboard/campus-access/page.tsx",
  "src/app/api/campus/intelligence/route.ts",
  "src/db/schema/access.ts",
] as const;

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function asRow(
  input: ReturnType<typeof vantaAssessmentFixture>,
  overrides?: Partial<AppReportRow>,
): AppReportRow {
  return {
    id: overrides?.id ?? "r0000000-0000-4000-8000-0000000000aa",
    schemaVersion: input.schemaVersion,
    eventId: input.eventId,
    eventType: input.eventType,
    sourceApp: input.sourceApp,
    sourceEnvironment: input.sourceEnvironment,
    externalAthleteId: input.externalAthleteId,
    athleteId: input.athleteId ?? ATHLETE_NO_FITMAP,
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

function vantaPlusGameSpeedReports(): AppReportRow[] {
  const older = daysAgo(10);
  const newer = daysAgo(1);
  return [
    asRow(
      vantaAssessmentFixture({
        eventId: "vanta-evt-indep-001",
        idempotencyKey: "vanta:indep:001",
        athleteId: ATHLETE_NO_FITMAP,
        occurredAt: older,
        reportedAt: older,
        payload: {
          title: "Vanta block",
          summary: "Acceleration session",
          measurements: [{ name: "peakVelocity", value: 7.1, unit: "m/s" }],
          metrics: { peakVelocity: 7.1, overallScore: 79 },
        },
      }),
      { id: "indep-v1" },
    ),
    asRow(
      vantaAssessmentFixture({
        eventId: "vanta-evt-indep-002",
        idempotencyKey: "vanta:indep:002",
        athleteId: ATHLETE_NO_FITMAP,
        occurredAt: newer,
        reportedAt: newer,
        payload: {
          title: "Vanta block",
          summary: "Acceleration session",
          measurements: [{ name: "peakVelocity", value: 7.1, unit: "m/s" }],
          metrics: { peakVelocity: 7.1, overallScore: 79 },
        },
      }),
      { id: "indep-v2" },
    ),
    asRow(
      gamespeedRoundFixture({
        eventId: "gamespeed-evt-indep-010",
        idempotencyKey: "gamespeed:indep:010",
        athleteId: ATHLETE_NO_FITMAP,
        occurredAt: older,
        reportedAt: older,
        payload: {
          title: "GameSpeed round",
          summary: "Practice round",
          metrics: { score: 68, accuracy: 0.79 },
          attributes: { client_round_id: "indep-010" },
        },
        provenance: {
          sourceReferences: [{ type: "gamespeed_round", id: "indep-010" }],
          sourceRecordId: "indep-010",
        },
      }),
      { id: "indep-g1" },
    ),
    asRow(
      gamespeedRoundFixture({
        eventId: "gamespeed-evt-indep-011",
        idempotencyKey: "gamespeed:indep:011",
        athleteId: ATHLETE_NO_FITMAP,
        occurredAt: newer,
        reportedAt: newer,
        payload: {
          title: "GameSpeed round",
          summary: "Practice round",
          metrics: { score: 84, accuracy: 0.91 },
          attributes: { client_round_id: "indep-011" },
        },
        provenance: {
          sourceReferences: [{ type: "gamespeed_round", id: "indep-011" }],
          sourceRecordId: "indep-011",
        },
      }),
      { id: "indep-g2" },
    ),
  ];
}

function vantaGameSpeedInventory() {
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
    ],
  });
}

function noFitMapSources(value: unknown): void {
  const serialized = JSON.stringify(value).toLowerCase();
  expect(serialized).not.toMatch(/recruiting_fitmap|fitmap/);
}

describe("platform module ownership", () => {
  it("core Graph / Intelligence / Access / Campus modules do not import FitMap", () => {
    const fitMapImport = /from ["']@\/lib\/fitmap/;
    for (const relative of CORE_MODULES) {
      const filePath = path.join(ROOT, relative);
      expect(existsSync(filePath), relative).toBe(true);
      const source = readFileSync(filePath, "utf8");
      expect(source, relative).not.toMatch(fitMapImport);
    }
  });

  it("Campus Access routes and schema are not recruiting-owned", () => {
    expect(existsSync(path.join(ROOT, "src/app/dashboard/campus-access/page.tsx"))).toBe(
      true,
    );
    expect(existsSync(path.join(ROOT, "src/app/api/campus/intelligence/route.ts"))).toBe(
      true,
    );
    const campusPage = readFileSync(
      path.join(ROOT, "src/app/dashboard/campus-access/page.tsx"),
      "utf8",
    );
    expect(campusPage).not.toMatch(/fitmap|recruiting-fitmap/i);
    const migration = readFileSync(
      path.join(ROOT, "src/db/migrations/0038_unified_operating_system.sql"),
      "utf8",
    );
    expect(migration).toMatch(/athlete_signals/);
    expect(migration).toMatch(/access_plans/);
    expect(migration).not.toMatch(/fitmap_/);
  });
});

describe("independence — GameSpeed + Vanta, no Recruit FitMap", () => {
  it("still produces Graph, Intelligence, and a next-best action", () => {
    const reports = vantaPlusGameSpeedReports();
    expect(reports.every((row) => row.sourceApp !== "recruiting_fitmap")).toBe(true);
    expect(reports.every((row) => !row.eventType.startsWith("recruiting."))).toBe(true);

    const graph = buildAthleteGraphFromReports(reports);
    expect(graph.nodes.find((n) => n.id === "movement_performance")?.evidenceCount).toBeGreaterThan(
      0,
    );
    expect(graph.nodes.find((n) => n.id === "cognitive_gamespeed")?.evidenceCount).toBeGreaterThan(
      0,
    );
    const recruitingNode = graph.nodes.find((n) => n.id === "recruiting_signal");
    expect(recruitingNode?.evidenceCount ?? 0).toBe(0);

    const signals = extractSignalsFromReports(reports);
    expect(signals.some((s) => s.source === "vanta")).toBe(true);
    expect(signals.some((s) => s.source === "gamespeed")).toBe(true);
    expect(signals.some((s) => s.source === "recruiting_fitmap")).toBe(false);
    noFitMapSources(signals);

    const analysis = analyzeCrossSource({
      reports,
      graph,
      momentum: computeSpineMomentum(reports),
      integrations: vantaGameSpeedInventory(),
      evidenceVersion: evidenceVersionFromReports(reports),
      signals,
    });
    expect(analysis.dataAdequacy).not.toBe("insufficient");
    expect(analysis.crossSystemInsights.length).toBeGreaterThan(0);
    expect(analysis.nextBestActions.length).toBeGreaterThan(0);
    expect(analysis.crossSystemInsights[0]!.sources).toEqual(
      expect.arrayContaining(["gamespeed", "vanta"]),
    );
    expect(analysis.crossSystemInsights[0]!.sources).not.toContain("recruiting_fitmap");

    const autopilot = mergeIntelligenceIntoAutopilot({
      analysis,
      fallback: buildAutopilotFromIntelligence({
        reports,
        graph,
        momentum: computeSpineMomentum(reports),
      }),
    });
    expect(autopilot.actions.length).toBeGreaterThan(0);
    expect(autopilot.actions[0]!.humanApprovalRequired).toBe(true);
  });
});

describe("FitMap adapter — recruiting domain feeds platform signals", () => {
  it("empty FitMap input yields no signals and does not break Graph", () => {
    const reports = vantaPlusGameSpeedReports();
    const extra = fitMapSignalsFromSnapshot({
      athleteId: ATHLETE_NO_FITMAP,
      decisions: [],
    });
    expect(extra).toEqual([]);
    const graph = buildAthleteGraphFromReports(reports);
    expect(graph.totalEvidence).toBeGreaterThan(0);
  });

  it("FitMap shortlist/traits become AthleteSignals Intelligence can cite", () => {
    const reports = vantaPlusGameSpeedReports();
    const fitMapSignals = fitMapSignalsFromSnapshot({
      athleteId: ATHLETE_NO_FITMAP,
      valuedTraits: ["processing speed"],
      decisions: [
        {
          id: "dec-1",
          organizationName: "Example State",
          decision: "shortlist",
          updatedAt: daysAgo(1),
        },
        {
          id: "dec-2",
          organizationName: "North College",
          decision: "compare",
          updatedAt: daysAgo(2),
        },
      ],
    });
    expect(fitMapSignals.every((s) => s.source === "recruiting_fitmap")).toBe(true);
    expect(fitMapSignals.every((s) => s.category === "recruiting")).toBe(true);
    expect(fitMapSignals.some((s) => s.signalType === "recruiting_fitmap.shortlist_count")).toBe(
      true,
    );

    const hints = recruitingHintsFromFitMapSignals(fitMapSignals);
    expect(hints.targetCount).toBe(2);
    expect(hints.valuedTraits).toContain("processing speed");

    const merged = upsertSignals(extractSignalsFromReports(reports), fitMapSignals);
    const analysis = analyzeCrossSource({
      reports,
      graph: buildAthleteGraphFromReports(reports),
      momentum: computeSpineMomentum(reports),
      integrations: vantaGameSpeedInventory(),
      evidenceVersion: evidenceVersionFromReports(reports),
      signals: merged,
      recruiting: hints,
    });
    expect(analysis.crossSystemInsights.length).toBeGreaterThan(0);
    expect(analysis.nextBestActions.length).toBeGreaterThan(0);
    const recruitingCited = analysis.crossSystemInsights.some((insight) =>
      insight.evidence.some((item) => item.source === "recruiting_fitmap"),
    );
    expect(recruitingCited).toBe(true);
    const insightSources = analysis.crossSystemInsights.flatMap((insight) => insight.sources);
    expect(insightSources).toContain("recruiting_fitmap");
    expect(insightSources).not.toContain("nil_roster");
    expect(
      analysis.crossSystemInsights.some((insight) =>
        insight.evidence.some((item) => item.source === "nil_roster"),
      ),
    ).toBe(false);
  });
});

describe("Campus Access is independent of FitMap", () => {
  it("grants campus entitlements without recruiting.fitmap", () => {
    const access = resolveEntitlements({
      grants: [
        {
          subjectType: "organization",
          subjectId: "campus-org",
          planCode: "campus",
          status: "active",
          source: "subscription",
          entitlementOverrides: [],
        },
      ],
      catalog: [
        {
          code: "campus",
          name: "Campus without FitMap",
          entitlements: [
            "athlete_graph.basic",
            "intelligence.basic",
            "campus.dashboard",
            "campus.roster",
            "campus.intelligence",
          ],
        },
      ],
    });
    expect(hasEntitlement(access, "campus.dashboard")).toBe(true);
    expect(hasEntitlement(access, "campus.intelligence")).toBe(true);
    expect(hasEntitlement(access, "recruiting.fitmap")).toBe(false);

    expect(
      canCampusViewerReadAthlete({
        membership: {
          organizationId: "campus-org",
          userId: "staff-1",
          role: "staff",
          status: "active",
        },
        authorization: {
          athleteId: ATHLETE_NO_FITMAP,
          userId: "staff-1",
          organizationId: "campus-org",
        },
        athleteId: ATHLETE_NO_FITMAP,
      }),
    ).toBe(true);

    const rollup = aggregateCampusIntelligence({
      organizationId: "campus-org",
      authorized: [{ dataAdequacy: "partial", riskTitles: [] }],
      unauthorizedCount: 2,
    });
    expect(JSON.stringify(rollup)).not.toMatch(/fitmap/i);
    expect(rollup.authorizedAthleteCount).toBe(1);
  });
});

describe("empty / partial / stale / error states", () => {
  it("zero integrations stay insufficient and do not invent a performance finding", () => {
    const analysis = analyzeCrossSource({
      reports: [],
      graph: buildAthleteGraphFromReports([]),
      momentum: computeSpineMomentum([]),
      integrations: buildIntegrationInventory({ connectivity: [] }),
      evidenceVersion: "empty",
      signals: [],
    });
    expect(analysis.dataAdequacy).toBe("insufficient");
    expect(analysis.crossSystemInsights).toEqual([]);
    expect(analysis.nextBestActions[0]?.action).toMatch(
      /connect or capture a vanta|freshness window|evidence capture/i,
    );
    expect(JSON.stringify(analysis.nextBestActions)).not.toMatch(/fitmap/i);
  });

  it("a single connected source is partial, not a poor-performance judgment", () => {
    const reports = vantaPlusGameSpeedReports().filter((row) => row.sourceApp === "vanta");
    const analysis = analyzeCrossSource({
      reports,
      graph: buildAthleteGraphFromReports(reports),
      momentum: computeSpineMomentum(reports),
      integrations: buildIntegrationInventory({
        connectivity: [
          {
            sourceApp: "vanta",
            status: "Connected",
            reportCount: reports.length,
            lastSuccessAt: daysAgo(1),
            stale: false,
            reason: "Linked reports present for this athlete.",
          },
        ],
      }),
      evidenceVersion: evidenceVersionFromReports(reports),
    });
    expect(analysis.dataAdequacy).toBe("partial");
    expect(JSON.stringify(analysis)).not.toMatch(/poor performance|below average|failing/i);
  });

  it("FitMap-only evidence does not invent GameSpeed or Vanta measurements", () => {
    const fitMapSignals = fitMapSignalsFromSnapshot({
      athleteId: ATHLETE_NO_FITMAP,
      decisions: [
        {
          id: "dec-only",
          organizationName: "Example State",
          decision: "shortlist",
          updatedAt: daysAgo(1),
        },
      ],
    });
    const analysis = analyzeCrossSource({
      reports: [],
      graph: buildAthleteGraphFromReports([]),
      momentum: computeSpineMomentum([]),
      integrations: buildIntegrationInventory({ connectivity: [] }),
      evidenceVersion: "fitmap-only",
      signals: fitMapSignals,
      recruiting: recruitingHintsFromFitMapSignals(fitMapSignals),
    });
    expect(analysis.crossSystemInsights).toEqual([]);
    expect(JSON.stringify(analysis)).not.toMatch(/peakVelocity|gamespeed\.score/i);
    expect(fitMapSignals.every((signal) => signal.source === "recruiting_fitmap")).toBe(true);
  });

  it("stale linked evidence is a freshness gap, not a declining metric", () => {
    const stale = daysAgo(40);
    const reports = [
      asRow(
        vantaAssessmentFixture({
          eventId: "vanta-stale-only-001",
          idempotencyKey: "vanta:stale-only:001",
          athleteId: ATHLETE_NO_FITMAP,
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
        ],
      }),
      evidenceVersion: evidenceVersionFromReports(reports),
    });
    expect(["stale", "partial", "insufficient"]).toContain(analysis.dataAdequacy);
    expect(JSON.stringify(analysis.risks).toLowerCase()).not.toMatch(
      /slow|weak|declining athlete/,
    );
  });

  it("Intelligence empty-state copy does not send the athlete into FitMap", () => {
    const page = readFileSync(
      path.join(ROOT, "src/app/dashboard/intelligence/page.tsx"),
      "utf8",
    );
    expect(page).not.toMatch(/RECRUITING_FITMAP_PATH|Open Recruiting FitMap/);
    expect(page).toContain("/dashboard/athlete-graph");
    expect(page).toContain("Open Athlete Graph");
  });

  it("Autopilot handoff keeps Intelligence actions proposed, human-approved, and copy/draft-only", () => {
    const reports = vantaPlusGameSpeedReports();
    const analysis = analyzeCrossSource({
      reports,
      graph: buildAthleteGraphFromReports(reports),
      momentum: computeSpineMomentum(reports),
      integrations: vantaGameSpeedInventory(),
      evidenceVersion: evidenceVersionFromReports(reports),
    });
    const autopilot = mergeIntelligenceIntoAutopilot({
      analysis,
      fallback: buildAutopilotFromIntelligence({
        reports,
        graph: buildAthleteGraphFromReports(reports),
        momentum: computeSpineMomentum(reports),
      }),
    });
    expect(autopilot.notes.some((note) => /copy\/draft-only/i.test(note))).toBe(true);
    expect(autopilot.actions.every((action) => action.status === "proposed")).toBe(true);
    expect(autopilot.actions.some((action) => action.humanApprovalRequired)).toBe(true);
    expect(JSON.stringify(autopilot)).not.toMatch(/send email|send sms|auto-message/i);
  });
});
