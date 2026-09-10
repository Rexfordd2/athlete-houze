import type { AppReportInput } from "./contract";

const now = () => new Date().toISOString();

export function vantaAssessmentFixture(
  overrides?: Partial<AppReportInput>,
): AppReportInput {
  const ts = now();
  return {
    schemaVersion: "1.0.0",
    eventId: "vanta-evt-assessment-001",
    eventType: "performance.assessment.completed",
    sourceApp: "vanta",
    sourceEnvironment: "test",
    externalAthleteId: "vanta-athlete-demo-1",
    athleteId: "00000000-0000-4000-8000-000000000001",
    occurredAt: ts,
    reportedAt: ts,
    idempotencyKey: "vanta:assessment:001",
    payload: {
      title: "Demo Vanta assessment",
      summary: "Movement quality session completed (fixture)",
      measurements: [
        { name: "overallScore", value: 78, unit: "score" },
        { name: "peakVelocity", value: 7.2, unit: "m/s" },
      ],
      metrics: { overallScore: 78 },
      domainHints: ["physical_capacity", "movement_quality"],
    },
    units: { overallScore: "score", peakVelocity: "m/s" },
    provenance: {
      sourceReferences: [
        { type: "vanta_assessment", id: "assess-fixture-1", label: "Fixture" },
      ],
      deviceOrSystem: "vanta-fixture",
    },
    confidence: { score: 0.85, dataQuality: "high" },
    consent: { athleteConsent: true, sharingScope: "support_team" },
    ...overrides,
  };
}

export function vantaSessionFixture(
  overrides?: Partial<AppReportInput>,
): AppReportInput {
  const ts = now();
  return {
    schemaVersion: "1.0.0",
    eventId: "vanta-evt-session-001",
    eventType: "performance.training_session.completed",
    sourceApp: "vanta",
    sourceEnvironment: "test",
    externalAthleteId: "vanta-athlete-demo-1",
    athleteId: "00000000-0000-4000-8000-000000000001",
    occurredAt: ts,
    reportedAt: ts,
    idempotencyKey: "vanta:session:001",
    payload: {
      title: "Demo training session",
      summary: "Completed acceleration block (fixture)",
      metrics: { durationMinutes: 45 },
    },
    units: { durationMinutes: "min" },
    provenance: {
      sourceReferences: [{ type: "vanta_session", id: "session-fixture-1" }],
    },
    confidence: { dataQuality: "medium", score: 0.7 },
    consent: { sharingScope: "support_team" },
    ...overrides,
  };
}

export function nilProfileFixture(
  overrides?: Partial<AppReportInput>,
): AppReportInput {
  const ts = now();
  return {
    schemaVersion: "1.0.0",
    eventId: "nil-evt-profile-001",
    eventType: "athlete.profile.updated",
    sourceApp: "nil_roster",
    sourceEnvironment: "test",
    externalAthleteId: "nil-athlete-demo-1",
    athleteId: "00000000-0000-4000-8000-000000000001",
    occurredAt: ts,
    reportedAt: ts,
    idempotencyKey: "nil:profile:001",
    payload: {
      title: "Demo NIL Roster profile",
      summary: "Recruiting profile refreshed (fixture)",
      tags: ["football", "recruiting"],
    },
    units: {},
    provenance: {
      sourceReferences: [{ type: "nil_profile", id: "profile-fixture-1" }],
    },
    confidence: { dataQuality: "high", score: 0.9 },
    consent: { athleteConsent: true, sharingScope: "share_safe" },
    ...overrides,
  };
}

export function nilOpportunityFixture(
  overrides?: Partial<AppReportInput>,
): AppReportInput {
  const ts = now();
  return {
    schemaVersion: "1.0.0",
    eventId: "nil-evt-opportunity-001",
    eventType: "nil.opportunity.updated",
    sourceApp: "nil_roster",
    sourceEnvironment: "test",
    externalAthleteId: "nil-athlete-demo-1",
    athleteId: "00000000-0000-4000-8000-000000000001",
    occurredAt: ts,
    reportedAt: ts,
    idempotencyKey: "nil:opportunity:001",
    payload: {
      title: "Demo NIL opportunity",
      summary: "Local brand interest recorded (fixture — not a live deal)",
      metrics: { readinessScore: 62, interestLevel: 55 },
      attributes: { sourceRevision: "rev-001" },
    },
    units: { readinessScore: "score" },
    provenance: {
      sourceReferences: [{ type: "nil_opportunity", id: "opp-fixture-1" }],
      sourceRecordId: "opp-fixture-1",
    },
    confidence: { dataQuality: "medium", score: 0.65 },
    consent: { sharingScope: "restricted" },
    ...overrides,
  };
}

export function gamespeedRoundFixture(
  overrides?: Partial<AppReportInput>,
): AppReportInput {
  const ts = now();
  return {
    schemaVersion: "1.0.0",
    eventId: "gamespeed-evt-round-001",
    eventType: "gamespeed.round.completed",
    sourceApp: "gamespeed",
    sourceEnvironment: "test",
    externalAthleteId: "gamespeed-user-demo-1",
    occurredAt: ts,
    reportedAt: ts,
    idempotencyKey: "gamespeed:round:client-round-001",
    payload: {
      title: "GameSpeed round",
      summary: "App-recorded practice round (fixture — not verified football performance)",
      metrics: {
        score: 84,
        misses: 3,
        accuracy: 91,
        best_streak: 12,
      },
      attributes: {
        client_round_id: "client-round-001",
        mode: "reactionBenchmark",
        sport: "football",
        round_ts: ts,
      },
    },
    units: {
      score: "points",
      misses: "count",
      accuracy: "percent",
      best_streak: "count",
    },
    provenance: {
      sourceReferences: [{ type: "gamespeed_round", id: "client-round-001" }],
      sourceRecordId: "client-round-001",
      deviceOrSystem: "gamespeed",
      verificationStatus: "source_attested",
    },
    confidence: { dataQuality: "medium", score: 0.7, notes: "Device and sample limits apply." },
    consent: { athleteConsent: true, sharingScope: "internal" },
    ...overrides,
  };
}

/** Labeled demo fixtures — never present as live production data. */
export const DEMO_FIXTURES = {
  label: "DEMO FIXTURE — not live production data",
  vantaAssessment: vantaAssessmentFixture,
  vantaSession: vantaSessionFixture,
  nilProfile: nilProfileFixture,
  nilOpportunity: nilOpportunityFixture,
  gamespeedRound: gamespeedRoundFixture,
} as const;
