import { describe, expect, it } from "vitest";
import { validateAppReport } from "./contract";

const CLIENT_ROUND = "44444444-4444-4444-8444-444444444444";
const USER = "33333333-3333-4333-8333-333333333333";

/** Shape produced by the GameSpeed server sender. Keep the two in step. */
function gamespeedRoundReport() {
  return {
    schemaVersion: "1.0.0",
    eventId: `gamespeed-round-${CLIENT_ROUND}`,
    eventType: "gamespeed.round.completed",
    sourceSystem: "gamespeed",
    sourceEnvironment: "production",
    externalAthleteId: USER,
    occurredAt: "2026-10-22T18:00:00.000Z",
    receivedAt: "2026-10-22T18:00:02.000Z",
    sourceRecordId: CLIENT_ROUND,
    evidenceCategory: "performance",
    verificationStatus: "source_attested",
    consentScope: "support_team",
    idempotencyKey: `gamespeed:${CLIENT_ROUND}`,
    evidencePayload: {
      title: "GameSpeed round completed",
      summary:
        "In-app drill result. Reaction time is a measurement inside this game, not on-field ability or neurological function.",
      metrics: {
        score: 12,
        accuracy: 80,
        misses: 3,
        bestStreak: 4,
      },
      measurements: [
        { name: "score", value: 12, unit: "points" },
        { name: "medianReactionTimeMs", value: 240, unit: "ms" },
      ],
      attributes: {
        client_round_id: CLIENT_ROUND,
        mode: "reactionBenchmark",
        sport: "basketball",
        protocolVersion: 1,
        limitation:
          "Reaction times are in-app measurements for this drill. They are not a measure of on-field ability or neurological function.",
      },
    },
    units: { score: "points", medianReactionTimeMs: "ms" },
    provenance: {
      sourceReferences: [{ type: "gamespeed_round", id: CLIENT_ROUND }],
      deviceOrSystem: "gamespeed",
    },
    confidence: { dataQuality: "medium", score: 0.6 },
  };
}

describe("GameSpeed round contract", () => {
  it("accepts a consented round and keeps the in-app limitation", () => {
    const result = validateAppReport(gamespeedRoundReport());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sourceApp).toBe("gamespeed");
    expect(result.data.payload.attributes).toMatchObject({
      client_round_id: CLIENT_ROUND,
    });
    expect(JSON.stringify(result.data)).toContain("not a measure of on-field ability");
    expect(JSON.stringify(result.data)).not.toContain("neurological function confirmed");
  });

  it("rejects a round that omits the idempotent client id", () => {
    const report = gamespeedRoundReport();
    delete (report.evidencePayload.attributes as { client_round_id?: string }).client_round_id;
    const result = validateAppReport(report);
    expect(result.ok).toBe(false);
  });
});
