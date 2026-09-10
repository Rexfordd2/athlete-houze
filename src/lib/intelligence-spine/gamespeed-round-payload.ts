/**
 * Maps a durably saved GameSpeed user_rounds row into a gamespeed.round.completed
 * report. Import only saved fields. Never invent acceleration/agility scores.
 */

export type SavedGamespeedRound = {
  user_id: string;
  client_round_id: string;
  round_ts: string;
  mode: string;
  mode_name: string;
  sport: string | null;
  score: number;
  misses: number;
  accuracy: number;
  best_streak: number;
  median_reaction_time_ms: number | null;
  benchmark_score: number | null;
};

export function buildGamespeedRoundReport(
  row: SavedGamespeedRound,
  opts: {
    reportedAt: string;
    environment: "local" | "test" | "staging" | "preview" | "production";
  },
) {
  const metrics: Record<string, number> = {
    score: row.score,
    misses: row.misses,
    accuracy: row.accuracy,
    best_streak: row.best_streak,
  };
  const units: Record<string, string> = {
    score: "points",
    misses: "count",
    accuracy: "percent",
    best_streak: "count",
  };
  if (row.median_reaction_time_ms != null) {
    metrics.median_reaction_time_ms = row.median_reaction_time_ms;
    units.median_reaction_time_ms = "ms";
  }
  if (row.benchmark_score != null) {
    metrics.benchmark_score = row.benchmark_score;
    units.benchmark_score = "points";
  }

  return {
    schemaVersion: "1.0.0" as const,
    eventId: `gsround-${row.client_round_id}`.slice(0, 120),
    eventType: "gamespeed.round.completed" as const,
    sourceApp: "gamespeed" as const,
    sourceEnvironment: opts.environment,
    externalAthleteId: row.user_id,
    occurredAt: new Date(row.round_ts).toISOString(),
    reportedAt: opts.reportedAt,
    idempotencyKey: `gamespeed:round:${row.user_id}:${row.client_round_id}`,
    payload: {
      title: "GameSpeed practice round",
      summary:
        "App-recorded GameSpeed practice round — not independently verified football performance.",
      metrics,
      attributes: {
        client_round_id: row.client_round_id,
        round_ts: new Date(row.round_ts).toISOString(),
        mode: row.mode,
        mode_name: row.mode_name,
        sport: row.sport,
      },
    },
    units,
    provenance: {
      sourceReferences: [{ type: "gamespeed_round", id: row.client_round_id }],
      sourceRecordId: row.client_round_id,
      deviceOrSystem: "gamespeed",
      evidenceCategory: "performance" as const,
      verificationStatus: "source_attested" as const,
    },
    confidence: {
      dataQuality: "medium" as const,
      notes: "Device and sample limits apply. Not a combine or medical test.",
    },
    consent: {
      athleteConsent: true,
      sharingScope: "internal" as const,
    },
  };
}
