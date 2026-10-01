import { describe, expect, it, beforeEach } from "vitest";
import {
  validateAppReport,
  getPublicContractDocument,
  normalizeIncomingEvidenceEvent,
  toCanonicalEvidenceEvent,
  inferEvidenceCategory,
  buildSourceConnectivity,
  buildSessionEvidenceEvent,
  assertSessionEvidenceNotPersisted,
  deriveIntelligenceSurfaceState,
  getIntelligenceMetricsSnapshot,
  resetIntelligenceMetrics,
  recordIntelligenceMetric,
  vantaAssessmentFixture,
  nilOpportunityFixture,
  computeSpineMomentum,
  buildAthleteGraphFromReports,
  buildPassportFromReports,
  buildAutopilotFromIntelligence,
  evidenceVersionFromReports,
} from "@/lib/intelligence-spine";
import type { AppReportRow } from "@/db/schema";

const ATHLETE = "00000000-0000-4000-8000-000000000001";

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
    athleteId: input.athleteId ?? ATHLETE,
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

describe("canonical evidence contract", () => {
  it("accepts canonical field aliases for Vanta and NILRoster", () => {
    const canonicalVanta = {
      schemaVersion: "1.0.0",
      eventId: "vanta-canonical-001",
      eventType: "performance.assessment.completed",
      sourceSystem: "vanta",
      sourceEnvironment: "test",
      externalAthleteId: "vanta-athlete-demo-1",
      canonicalAthleteId: ATHLETE,
      occurredAt: new Date().toISOString(),
      receivedAt: new Date().toISOString(),
      sourceRecordId: "vanta-src-001",
      evidenceCategory: "performance",
      verificationStatus: "source_attested",
      consentScope: "support_team",
      correlationId: "corr-vanta-1",
      idempotencyKey: "vanta:canonical:001",
      evidencePayload: {
        title: "Canonical Vanta",
        summary: "Alias acceptance",
        metrics: { overallScore: 80 },
      },
      provenance: { sourceReferences: [{ type: "vanta", id: "1" }] },
      confidence: { dataQuality: "high", score: 0.9 },
    };

    const ok = validateAppReport(canonicalVanta);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.data.sourceApp).toBe("vanta");
      expect(ok.data.athleteId).toBe(ATHLETE);
      expect(ok.data.provenance).toMatchObject({
        sourceRecordId: "vanta-src-001",
        correlationId: "corr-vanta-1",
        evidenceCategory: "performance",
        verificationStatus: "source_attested",
      });
    }

    const canonicalNil = {
      schemaVersion: "1.0.0",
      eventId: "nil-canonical-001",
      eventType: "nil.opportunity.updated",
      sourceSystem: "nil_roster",
      sourceEnvironment: "test",
      externalAthleteId: "nil-athlete-demo-1",
      occurredAt: new Date().toISOString(),
      receivedAt: new Date().toISOString(),
      idempotencyKey: "nil:canonical:001",
      evidencePayload: { title: "Canonical NIL", summary: "Alias acceptance" },
      provenance: { sourceReferences: [] },
      confidence: { dataQuality: "medium" },
      consentScope: "share_safe",
    };
    expect(validateAppReport(canonicalNil).ok).toBe(true);
  });

  it("rejects unsupported schema versions safely", () => {
    const result = validateAppReport({
      ...vantaAssessmentFixture(),
      schemaVersion: "9.9.9",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorCode).toBe("UNSUPPORTED_SCHEMA_VERSION");
    }
  });

  it("documents fuzzy personal-data matching as disabled", () => {
    const doc = getPublicContractDocument();
    expect(doc.identityResolution.fuzzyPersonalDataMatching).toBe(false);
    expect(doc.identityResolution.autoLinkOnClaimedAthleteId).toBe(false);
    expect(doc.sourceApps).toContain("gamespeed");
    expect(doc.eventTypes.gamespeed).toContain("gamespeed.round.completed");
    expect(doc.canonicalFields).toContain("canonicalAthleteId");
    expect(doc.canonicalFields).toContain("correlationId");
  });

  it("maps normalize + toCanonical round trip without inventing athlete facts", () => {
    const fixture = vantaAssessmentFixture();
    const normalized = normalizeIncomingEvidenceEvent({
      ...fixture,
      sourceSystem: "vanta",
      evidencePayload: fixture.payload,
    });
    const validated = validateAppReport(normalized);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const canonical = toCanonicalEvidenceEvent({
      ...validated.data,
      payload: validated.data.payload as Record<string, unknown>,
      provenance: validated.data.provenance as Record<string, unknown>,
      confidence: validated.data.confidence as Record<string, unknown>,
      consent: validated.data.consent as Record<string, unknown>,
    });
    expect(canonical.sourceSystem).toBe("vanta");
    expect(canonical.evidenceCategory).toBe(
      inferEvidenceCategory(fixture.eventType),
    );
    expect(canonical.evidencePayload).toBeTruthy();
  });
});

describe("session evidence adapter", () => {
  it("builds session-only athlete_houze events and forbids persistence", () => {
    const built = buildSessionEvidenceEvent({
      eventType: "session.recruiting_board.scored",
      sessionKey: "synthetic-session-key-001",
      summary: "Board scored in session",
      metrics: { scored: 80, displayed: 25 },
    });
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.persistAllowed).toBe(false);
      expect(built.event.sourceApp).toBe("athlete_houze");
      expect(built.event.externalAthleteId.startsWith("session:")).toBe(true);
      expect(JSON.stringify(built.event)).not.toMatch(/@|phone|school/i);
    }
    expect(assertSessionEvidenceNotPersisted().persistAllowed).toBe(false);
  });
});

describe("source connectivity honesty", () => {
  it("labels Vanta and NILRoster Not connected without linked reports", () => {
    const connectivity = buildSourceConnectivity({
      credentialsConfigured: true,
      sync: [
        { sourceApp: "vanta", reportCount: 0, lastSuccessAt: null, stale: true },
        {
          sourceApp: "nil_roster",
          reportCount: 0,
          lastSuccessAt: null,
          stale: true,
        },
      ],
    });
    expect(
      connectivity.find((c) => c.sourceApp === "vanta")?.status,
    ).toBe("Not connected");
    expect(
      connectivity.find((c) => c.sourceApp === "nil_roster")?.status,
    ).toBe("Not connected");
  });

  it("does not claim Connected when ingest credentials are absent", () => {
    const connectivity = buildSourceConnectivity({
      credentialsConfigured: false,
      sync: [
        {
          sourceApp: "vanta",
          reportCount: 3,
          lastSuccessAt: new Date().toISOString(),
          stale: false,
        },
      ],
    });
    expect(
      connectivity.find((c) => c.sourceApp === "vanta")?.status,
    ).toBe("Not connected");
    expect(
      connectivity.find((c) => c.sourceApp === "gamespeed")?.status,
    ).toBe("Disabled");
  });
});

describe("surface states and projections", () => {
  it("derives conflicting / disconnected / ready surfaces", () => {
    expect(
      deriveIntelligenceSurfaceState({
        empty: true,
        partial: false,
        stale: false,
        conflicting: false,
        sourceDisconnected: true,
      }),
    ).toBe("source_disconnected");
    expect(
      deriveIntelligenceSurfaceState({
        empty: false,
        partial: false,
        stale: false,
        conflicting: true,
        sourceDisconnected: false,
      }),
    ).toBe("conflicting");
    expect(
      deriveIntelligenceSurfaceState({
        empty: false,
        partial: false,
        stale: false,
        conflicting: false,
        sourceDisconnected: false,
      }),
    ).toBe("ready");
  });

  it("recalculates momentum once for dual-source evidence and cites autopilot evidence", () => {
    const reports = [
      asRow(vantaAssessmentFixture()),
      asRow(nilOpportunityFixture(), {
        id: "r2",
        eventId: "nil-evt-opportunity-001",
        sourceApp: "nil_roster",
      }),
    ];
    const first = computeSpineMomentum(reports);
    const second = computeSpineMomentum(reports);
    expect(first.overall).toEqual(second.overall);
    expect(evidenceVersionFromReports(reports)).toBe(
      evidenceVersionFromReports(reports),
    );

    const graph = buildAthleteGraphFromReports(reports);
    const passport = buildPassportFromReports({
      athleteId: ATHLETE,
      viewerRole: "athlete",
      reports,
    });
    const autopilot = buildAutopilotFromIntelligence({
      reports,
      momentum: first,
      graph,
    });
    expect(passport.verifiedEvidenceCount).toBe(2);
    expect(graph.nodes.some((n) => n.evidenceCount > 0)).toBe(true);
    expect(
      autopilot.actions.every(
        (a) =>
          a.linkedEvidenceEventIds.length > 0 ||
          a.reason.toLowerCase().includes("lacks verified evidence") ||
          a.reason.toLowerCase().includes("missing"),
      ),
    ).toBe(true);
    expect(autopilot.notes.some((n) => n.toLowerCase().includes("auto-send"))).toBe(
      true,
    );
  });
});

describe("privacy-safe observability", () => {
  beforeEach(() => {
    resetIntelligenceMetrics();
  });

  it("increments counters without storing athlete content", () => {
    recordIntelligenceMetric("source_events_accepted");
    recordIntelligenceMetric("events_quarantined");
    const snap = getIntelligenceMetricsSnapshot();
    expect(snap.counters.source_events_accepted).toBe(1);
    expect(snap.counters.events_quarantined).toBe(1);
    expect(JSON.stringify(snap)).not.toMatch(/@example|school|phone/i);
  });
});
