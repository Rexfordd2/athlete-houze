import { describe, expect, it } from "vitest";
import { validateAppReport } from "./contract";

const ACTIVITY = "lesson-leverage-1";
const USER = "55555555-5555-4555-8555-555555555555";

function secretsCompletion(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: "1.0.0",
    eventId: `secrets-activity-${ACTIVITY}`,
    eventType: "learning.activity.completed",
    sourceSystem: "secrets_to_athleticism",
    sourceEnvironment: "production",
    externalAthleteId: USER,
    occurredAt: "2026-10-22T18:00:00.000Z",
    receivedAt: "2026-10-22T18:00:02.000Z",
    sourceRecordId: ACTIVITY,
    evidenceCategory: "other",
    verificationStatus: "source_attested",
    consentScope: "support_team",
    idempotencyKey: `secrets:${ACTIVITY}`,
    evidencePayload: {
      title: "Leverage check",
      summary: "Completed the leverage lesson.",
      attributes: {
        activity_id: ACTIVITY,
        activity_kind: "lesson",
        sport: "basketball",
        outcome: "completed",
      },
    },
    ...overrides,
  };
}

describe("Secrets learning completion contract", () => {
  it("accepts the minimum consented summary", () => {
    const result = validateAppReport(secretsCompletion());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.sourceApp).toBe("secrets_to_athleticism");
    expect(result.data.eventType).toBe("learning.activity.completed");
    expect(result.data.payload.attributes).toMatchObject({
      activity_id: ACTIVITY,
      outcome: "completed",
    });
  });

  it("rejects a coaching conversation, a journal, and camera media", () => {
    for (const extra of [
      { conversation: "what the coach said" },
      { journal: "private notes" },
      { cameraMediaUrl: "https://example.invalid/raw.mp4" },
      { healthStatus: "injured" },
    ]) {
      const report = secretsCompletion();
      report.evidencePayload = {
        ...report.evidencePayload,
        attributes: { ...report.evidencePayload.attributes, ...extra },
      };
      const result = validateAppReport(report);
      expect(result.ok).toBe(false);
    }
  });

  it("rejects a summary long enough to carry a conversation", () => {
    const report = secretsCompletion();
    report.evidencePayload = {
      ...report.evidencePayload,
      summary: "x".repeat(281),
    };
    expect(validateAppReport(report).ok).toBe(false);
  });

  it("rejects an outcome outside the product statuses", () => {
    const report = secretsCompletion();
    report.evidencePayload = {
      ...report.evidencePayload,
      attributes: { ...report.evidencePayload.attributes, outcome: "elite" },
    };
    expect(validateAppReport(report).ok).toBe(false);
  });
});
