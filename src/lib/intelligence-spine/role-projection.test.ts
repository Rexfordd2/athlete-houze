import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  canRoleReadEventType,
  canRoleReadGraphNode,
  diagnosticsAllowedForScope,
  projectIntelligenceForRole,
  stakeholderRoleForRelationship,
  type IntelligenceBundle,
} from "@/lib/intelligence-spine";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

function bundle(): IntelligenceBundle {
  return {
    athleteId: "a1",
    displayName: "Athlete",
    evidenceVersion: "v1",
    reports: [
      {
        eventId: "evt-perf",
        eventType: "performance.session.completed",
        sourceApp: "vanta",
        occurredAt: "2026-01-01T00:00:00.000Z",
        identityStatus: "matched",
        sharingScope: "internal",
      },
      {
        eventId: "evt-brand",
        eventType: "brand.metric.updated",
        sourceApp: "nil_roster",
        occurredAt: "2026-01-02T00:00:00.000Z",
        identityStatus: "conflict",
        sharingScope: "internal",
      },
    ],
    sync: [
      { sourceApp: "vanta", lastSuccessAt: null, reportCount: 1, stale: false },
    ],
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
    gamespeedConnection: {
      sourceApp: "gamespeed",
      status: "disabled",
      externalAthleteId: null,
      consentedAt: null,
      backfillConsentedAt: null,
      lastSyncAt: null,
      disconnectedAt: null,
      linkedReportCount: 0,
      reason: "test fixture",
    },
    graph: {
      nodes: [
        {
          id: "movement_performance",
          label: "Movement & performance",
          domain: "physical_capacity",
          currentState: "active",
          trend: "up",
          evidenceCount: 1,
          lastUpdatedAt: null,
          sourceApps: ["vanta"],
          dataCompleteness: 0.3,
          confidence: null,
          relatedGoals: [],
          relatedRisks: [],
          relatedOpportunities: [],
          evidenceEventIds: ["evt-perf"],
        },
        {
          id: "brand_portfolio",
          label: "Brand & portfolio proof",
          domain: "opportunity_identity",
          currentState: "emerging",
          trend: "flat",
          evidenceCount: 1,
          lastUpdatedAt: null,
          sourceApps: ["nil_roster"],
          dataCompleteness: 0.3,
          confidence: null,
          relatedGoals: [],
          relatedRisks: [],
          relatedOpportunities: [],
          evidenceEventIds: ["evt-brand"],
        },
      ],
      totalEvidence: 2,
      sourceApps: ["vanta", "nil_roster"],
      lastUpdatedAt: null,
    },
    passport: {
      athleteId: "a1",
      viewerRole: "coach",
      identity: { displayHint: "Athlete", sportContext: "football" },
      fields: [],
      readinessIndicators: [],
      verifiedEvidenceCount: 2,
      generatedAt: "2026-01-02T00:00:00.000Z",
    },
    momentum: {
      overall: { status: "insufficient", missing: [], explanation: "" },
      dimensions: {},
    } as unknown as IntelligenceBundle["momentum"],
    autopilot: {
      actions: [
        {
          id: "act-1",
          action: "Confirm film",
          reason: "",
          owner: "athlete",
          priority: "high",
          recommendedCadence: "weekly",
          humanApprovalRequired: true,
          linkedEvidenceEventIds: ["evt-perf", "evt-brand"],
        },
      ],
      notes: [],
    } as unknown as IntelligenceBundle["autopilot"],
    briefs: [
      { role: "coach", evidenceEventIds: ["evt-perf", "evt-brand"] },
      { role: "sponsor", evidenceEventIds: ["evt-brand"] },
    ] as unknown as IntelligenceBundle["briefs"],
    ai: { used: false, fallbackReason: "no provider", stale: false },
    computation: { lastSuccessfulAt: "2026-01-02T00:00:00.000Z", lastFailedAt: null },
    states: {
      empty: false,
      partial: false,
      sourceDisconnected: false,
      processing: false,
      ready: true,
      stale: false,
      conflicting: false,
      surface: "ready",
    },
  };
}

describe("Intelligence viewer role comes from the stored relationship", () => {
  it("maps each relationship type to one stakeholder role", () => {
    expect(stakeholderRoleForRelationship("athlete_self")).toBe("athlete");
    expect(stakeholderRoleForRelationship("guardian")).toBe("parent");
    expect(stakeholderRoleForRelationship("coach")).toBe("coach");
    expect(stakeholderRoleForRelationship("trainer")).toBe("coach");
    expect(stakeholderRoleForRelationship("authorized_operator")).toBe(
      "administrator",
    );
  });

  it("falls back to the narrowest role when no relationship is present", () => {
    expect(stakeholderRoleForRelationship(null)).toBe("coach");
    expect(stakeholderRoleForRelationship(undefined)).toBe("coach");
  });

  it("only grants diagnostics to an operator_only read scope", () => {
    expect(diagnosticsAllowedForScope(["journey", "operator_only"])).toBe(true);
    expect(diagnosticsAllowedForScope(["journey", "athlete_private"])).toBe(false);
    expect(diagnosticsAllowedForScope([])).toBe(false);
  });
});

describe("field-level projection beyond passport", () => {
  it("withholds brand evidence from a coach across graph, reports, autopilot, and briefs", () => {
    const projected = projectIntelligenceForRole({
      bundle: bundle(),
      viewerRole: "coach",
      includeDiagnostics: false,
    });

    expect(projected.graph.nodes.map((node) => node.id)).toEqual([
      "movement_performance",
    ]);
    expect(projected.graph.totalEvidence).toBe(1);
    expect(projected.graph.sourceApps).toEqual(["vanta"]);
    expect(projected.projection.withheldGraphNodeCount).toBe(1);

    expect(projected.reports.map((r) => r.eventId)).toEqual(["evt-perf"]);
    expect(projected.projection.withheldReportCount).toBe(1);

    expect(projected.autopilot.actions[0]!.linkedEvidenceEventIds).toEqual([
      "evt-perf",
    ]);
    expect(projected.briefs.map((b) => b.role)).toEqual(["coach"]);
    expect(projected.briefs[0]!.evidenceEventIds).toEqual(["evt-perf"]);
    expect(JSON.stringify(projected)).not.toContain("evt-brand");
  });

  it("withholds private GameSpeed rounds and connection ids from a coach", () => {
    const base = bundle();
    const projected = projectIntelligenceForRole({
      bundle: {
        ...base,
        reports: [
          ...base.reports,
          {
            eventId: "evt-gs",
            eventType: "gamespeed.round.completed",
            sourceApp: "gamespeed",
            occurredAt: "2026-01-03T00:00:00.000Z",
            identityStatus: "linked",
            sharingScope: "internal",
          },
        ],
        gamespeedConnection: {
          ...base.gamespeedConnection,
          status: "connected",
          externalAthleteId: "gs-user-secret",
          linkedReportCount: 1,
        },
        graph: {
          ...base.graph,
          nodes: [
            ...base.graph.nodes,
            {
              id: "gamespeed_practice",
              label: "GameSpeed practice rounds",
              domain: "physical_capacity",
              currentState: "emerging",
              trend: "flat",
              evidenceCount: 1,
              lastUpdatedAt: null,
              sourceApps: ["gamespeed"],
              dataCompleteness: 0.3,
              confidence: null,
              relatedGoals: [],
              relatedRisks: [],
              relatedOpportunities: [],
              evidenceEventIds: ["evt-gs"],
            },
          ],
        },
      },
      viewerRole: "coach",
      includeDiagnostics: false,
    });
    expect(projected.reports.some((report) => report.sourceApp === "gamespeed")).toBe(
      false,
    );
    expect(projected.graph.nodes.some((node) => node.id === "gamespeed_practice")).toBe(
      false,
    );
    expect(projected.gamespeedConnection.externalAthleteId).toBeNull();
    expect(JSON.stringify(projected)).not.toContain("gs-user-secret");
    expect(JSON.stringify(projected)).not.toContain("evt-gs");
  });

  it("hides identity conflict status and platform diagnostics from non-operators", () => {
    const projected = projectIntelligenceForRole({
      bundle: bundle(),
      viewerRole: "athlete",
      includeDiagnostics: false,
    });
    expect(projected.reports.every((r) => r.identityStatus === "not_disclosed")).toBe(
      true,
    );
    expect(projected.connectivity).toEqual([]);
    expect(projected.sync).toEqual([]);
    expect(projected.ai.fallbackReason).toBeNull();
    expect(projected.projection.diagnosticsIncluded).toBe(false);
  });

  it("keeps the full bundle for an operator", () => {
    const projected = projectIntelligenceForRole({
      bundle: bundle(),
      viewerRole: "administrator",
      includeDiagnostics: true,
    });
    expect(projected.graph.nodes).toHaveLength(2);
    expect(projected.reports.map((r) => r.identityStatus)).toContain("conflict");
    expect(projected.connectivity).toHaveLength(1);
    expect(projected.ai.fallbackReason).toBe("no provider");
  });

  it("fails closed on an unmapped graph node or event type", () => {
    expect(canRoleReadGraphNode("coach", "some_future_node")).toBe(false);
    expect(canRoleReadGraphNode("athlete", "some_future_node")).toBe(true);
    expect(canRoleReadEventType("coach", "health.record.added")).toBe(false);
    expect(canRoleReadEventType("administrator", "health.record.added")).toBe(true);
  });
});

describe("Intelligence and Athlete Graph surfaces", () => {
  it("removes the role switcher and binds the projection server-side", () => {
    const page = read("src/app/dashboard/intelligence/page.tsx");
    expect(page).toContain("stakeholderRoleForRelationship");
    expect(page).toContain("projectIntelligenceForRole");
    expect(page).not.toContain("params.role");
    expect(page).not.toContain("STAKEHOLDER_ROLES");

    const dashboard = read("src/components/dashboard/IntelligenceDashboard.tsx");
    expect(dashboard).not.toContain("/dashboard/intelligence?role=");
    expect(dashboard).not.toContain("STAKEHOLDER_ROLES");
    for (const label of ["Findings", "Evidence", "Trends"]) {
      expect(read("src/lib/intelligence-spine/intelligence-tabs.ts")).toContain(label);
    }
    // Connectivity diagnostics only render for an authorized operator.
    expect(dashboard).toContain("bundle.projection.diagnosticsIncluded");

    const api = read("src/app/api/athletes/[athleteId]/intelligence/route.ts");
    expect(api).toContain("stakeholderRoleForRelationship");
    expect(api).toContain("projectIntelligenceForRole");
    expect(api).not.toContain('searchParams.get("role")');
  });

  it("scopes Athlete Graph reads to the caller's relationship with bounded queries", () => {
    const page = read("src/app/dashboard/athlete-graph/page.tsx");
    expect(page).toContain("requirePageAthleteAccess");
    expect(page).toContain("graphAudienceForRelationship");
    expect(page).toContain("AthleteSurfaceState");
    expect(page).toContain("RetrySurfaceButton");
    expect(page).toContain("does not send you through Setup");
    // Only the requested tab's queries run.
    expect(page).toContain('tab === "evidence"');
    expect(page).toContain('tab === "progress"');

    const reads = read("src/lib/athlete-graph/load-graph-tab.ts");
    expect(reads).toContain("server-only");
    expect(reads).toContain("scopesForAudience");
    expect(reads).toMatch(/\.limit\(GRAPH_OBSERVATION_LIMIT \+ 1\)/);
    expect(reads).toMatch(/\.limit\(GRAPH_TREND_LIMIT\)/);
    // Visibility is filtered in SQL, never after the fact.
    expect(reads).toContain("inArray(athleteObservations.visibility");
    expect(reads).toContain("inArray(athleteGraphEvidence.visibility");
    expect(reads).toContain("inArray(athleteDomainTrends.visibility");
  });

  it("shows real provenance on every measurement row", () => {
    const workspace = read("src/components/dashboard/AthleteGraphWorkspace.tsx");
    expect(workspace).toContain("Observed {formatDate(row.observedAt)}");
    expect(workspace).toContain("SOURCE_LABELS[row.source]");
    expect(workspace).toContain("row.unit");
    expect(workspace).toContain("review due");
    expect(workspace).toContain("no review scheduled");
    // Missing measurements are never rendered as a low score.
    expect(workspace).toContain("Not recorded");
    expect(workspace).toContain("A missing measurement is not scored as a low one");
  });

  it("persists self-reported profile fields instead of only browser storage", () => {
    const action = read("src/app/actions/save-graph-measurement.ts");
    expect(action).toContain('"use server"');
    expect(action).toContain("requirePageAthleteAccess");
    expect(action).toContain('canWriteAthleteResource(access.relationship, "progressive_profile")');
    expect(action).toContain("createObservation");
    // The athlete is resolved from the session, not submitted by the client.
    expect(action).not.toMatch(/athleteId:\s*(input|params|raw)/);
    expect(action).toContain("DEMO_ATHLETE_ID");
  });

  it("keeps profile and progress routes live as Graph compatibility views", () => {
    const profile = read("src/app/dashboard/profile/page.tsx");
    expect(profile).toContain('redirect("/dashboard/athlete-graph?tab=profile")');
    const progress = read("src/app/dashboard/progress/page.tsx");
    expect(progress).toContain('redirect("/dashboard/athlete-graph?tab=progress")');
  });
});
