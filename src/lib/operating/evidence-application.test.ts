import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateAppReport } from "@/lib/intelligence-spine/contract";
import { prepareLinkedIntelligenceReport } from "@/lib/intelligence-spine/ingest";
import { candidateOperatingAppReport } from "./evidence-verification";
import { validateOperatingToolResult } from "./tool-dispatch";

const idempotencyKey = `op_${"b".repeat(64)}`;
const athleteId = "11111111-1111-4111-8111-111111111111";

function validatedResult() {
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
    },
    { executionIdempotencyKey: idempotencyKey, sourceSystem: "gamespeed" },
  );
}

describe("operating evidence application contract", () => {
  it("prepares a linked report from the trusted source system", () => {
    const result = validatedResult();
    expect(result).not.toBeNull();
    const candidate = candidateOperatingAppReport({
      result: result!,
      athleteId,
      reportedAt: "2026-10-04T12:00:00.000Z",
      correlationId: "22222222-2222-4222-8222-222222222222",
      sourceEnvironment: "staging",
    });
    const validated = validateAppReport(candidate);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;
    const prepared = prepareLinkedIntelligenceReport(validated.data, athleteId);
    expect(prepared.sourceApp).toBe("gamespeed");
    expect(prepared.sourceEnvironment).toBe("staging");
    expect(prepared.identityStatus).toBe("linked");
    expect(prepared.processingStatus).toBe("accepted");
    expect(prepared.athleteId).toBe(athleteId);
    expect(prepared.provenance.sourceReferences).toEqual([{ type: "gamespeed", id: "evt-round-1" }]);
    expect(prepared.provenance.verificationStatus).toBe("source_attested");
    expect(prepared.consent).toEqual({ sharingScope: "internal" });
    expect(JSON.stringify(prepared)).not.toContain("athleteConsent");
  });

  it("applies attested evidence without completing the job or linking identity", () => {
    const application = readFileSync(new URL("./evidence-application.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    const ingest = readFileSync(new URL("../intelligence-spine/ingest.ts", import.meta.url), "utf8");
    const guarded = ingest.slice(ingest.indexOf("export async function insertGuardedLinkedAppReport"));
    expect(application).toContain("insertGuardedLinkedAppReport");
    expect(application).toContain("prepareLinkedIntelligenceReport");
    expect(application).toContain("validateAppReport");
    expect(application).toContain("'source_attested'");
    expect(application).toContain("evidence_intelligence_ingested");
    expect(application).not.toContain("operator_verified");
    expect(application).not.toContain("athleteConsent");
    expect(application).not.toContain("resolveAthleteIdentity");
    expect(application).not.toContain("linkExternalIdentity");
    expect(application).not.toContain("upsertConsentedIdentity");
    expect(application).not.toContain("ingestAppReport");
    expect(application).not.toContain("athlete_delivery_items");
    expect(application).not.toContain("intelligence_snapshots");
    expect(application).not.toContain("intelligence_briefs");
    expect(application).not.toMatch(/\.transaction\s*\(/);
    expect(application).not.toMatch(/evidence_ids\s*=/);
    expect(application).not.toMatch(/state\s*=\s*'completed'/);
    expect(guarded).not.toContain("resolveAthleteIdentity");
    expect(guarded).not.toContain("linkExternalIdentity");
    expect(guarded).not.toContain("upsertConsentedIdentity");
    expect(guarded).not.toContain("athlete_signals");
    expect(guarded).not.toContain("intelligence_snapshots");
    expect(guarded).not.toMatch(/\.transaction\s*\(/);
    expect(guarded).not.toMatch(/update\s+athlete_external_identities/i);
    expect(guarded).not.toMatch(/insert\s+into\s+athlete_external_identities/i);
  });
});
