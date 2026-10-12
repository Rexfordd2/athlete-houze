import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateAppReport } from "@/lib/intelligence-spine/contract";
import { candidateOperatingAppReport } from "./evidence-verification";
import { validateOperatingToolResult } from "./tool-dispatch";

const idempotencyKey = `op_${"a".repeat(64)}`;
const athleteId = "11111111-1111-4111-8111-111111111111";
const reportedAt = "2026-10-04T12:00:00.000Z";
const correlationId = "22222222-2222-4222-8222-222222222222";

function validatedResult(overrides: Record<string, unknown> = {}) {
  return validateOperatingToolResult(
    {
      status: "completed",
      sourceSystem: "gamespeed",
      externalAthleteId: "ext-gs-1",
      eventType: "gamespeed.round.completed",
      eventId: "evt-round-1",
      idempotencyKey,
      occurredAt: "2026-10-03T12:00:00.000Z",
      subject: "Round captured",
      payload: {
        metrics: { score: 88 },
        attributes: { client_round_id: "round-001" },
      },
      units: { score: "points" },
      ...overrides,
    },
    { executionIdempotencyKey: idempotencyKey, sourceSystem: String(overrides.sourceSystem ?? "gamespeed") },
  );
}

describe("operating evidence attestation contract", () => {
  it("preflights a gamespeed result without claiming athlete consent", () => {
    const result = validatedResult();
    expect(result).not.toBeNull();
    const candidate = candidateOperatingAppReport({
      result: result!,
      athleteId,
      reportedAt,
      correlationId,
      sourceEnvironment: "staging",
    });
    const validated = validateAppReport(candidate);
    expect(validated.ok).toBe(true);
    expect(candidate.consent).toEqual({ sharingScope: "internal" });
    expect(JSON.stringify(candidate)).not.toContain("athleteConsent");
    expect(candidate.sourceEnvironment).toBe("staging");
    expect(candidate.provenance).toMatchObject({
      sourceReferences: [{ type: "gamespeed", id: "evt-round-1" }],
    });
    if (validated.ok) {
      expect(validated.data.provenance.verificationStatus).toBe("source_attested");
      expect(validated.data.provenance.sourceRecordId).toBe("evt-round-1");
      expect(validated.data.provenance.correlationId).toBe(correlationId);
      expect(validated.data.provenance.sourceReferences).toEqual([
        { type: "gamespeed", id: "evt-round-1" },
      ]);
    }
  });

  it("does not reshape an incompatible payload into a passing report", () => {
    const result = validatedResult({
      eventType: "measurement.recorded",
      payload: { metric: "sprint", value: 4.5 },
    });
    expect(result).not.toBeNull();
    const candidate = candidateOperatingAppReport({
      result: result!,
      athleteId,
      reportedAt,
      correlationId,
      sourceEnvironment: "local",
    });
    expect(candidate.payload).toEqual({ metric: "sprint", value: 4.5 });
    expect(validateAppReport(candidate).ok).toBe(false);
    const unsupported = validatedResult({ sourceSystem: "synthetic-lab" });
    expect(unsupported).not.toBeNull();
    expect(
      validateAppReport(
        candidateOperatingAppReport({
          result: unsupported!,
          athleteId,
          reportedAt,
          correlationId,
          sourceEnvironment: "local",
        }),
      ).ok,
    ).toBe(false);
  });

  it("attests from stored execution facts without ingesting or linking identity", () => {
    const source = readFileSync(new URL("./evidence-verification.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).toContain("validateAppReport");
    expect(source).toContain("validateOperatingToolResult");
    expect(source).toContain("operatingToolResultIntegrityHash");
    expect(source).toContain("operatingRecomputedPlanHashSql");
    expect(source).toContain("'source_attested'");
    expect(source).toContain("SOURCE_APPS");
    expect(source).toContain("SOURCE_ENVIRONMENTS");
    expect(source).toContain("evidence_source_attested");
    expect(source).not.toContain("operator_verified");
    expect(source).not.toContain("athleteConsent");
    expect(source).not.toContain("ingestAppReport");
    expect(source).not.toContain("linkExternalIdentity");
    expect(source).not.toContain("upsertConsentedIdentity");
    expect(source).not.toContain("resolveAthleteIdentity");
    expect(source).not.toContain("app_reports");
    expect(source).not.toContain("athlete_signals");
    expect(source).not.toContain("athlete_delivery_items");
    expect(source).not.toContain("athlete_graph_evidence");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/evidence_ids\s*=/);
    expect(source).not.toMatch(/insert\s+into\s+athlete_external_identities/i);
    expect(source).not.toMatch(/update\s+athlete_external_identities/i);
  });
});
