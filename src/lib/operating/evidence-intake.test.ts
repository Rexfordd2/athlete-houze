import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SOURCE_ENVIRONMENTS } from "@/lib/intelligence-spine/contract";
import { operatingSourceEnvironment, validateOperatingToolResult } from "./tool-dispatch";

describe("operating evidence intake", () => {
  it("accepts only the Intelligence Spine environment allowlist", () => {
    for (const environment of SOURCE_ENVIRONMENTS) {
      expect(operatingSourceEnvironment(environment)).toBe(environment);
    }
    for (const environment of ["", "qa", "Test", "production-eu", " TEST "]) {
      expect(operatingSourceEnvironment(environment)).toBeNull();
    }
    expect(operatingSourceEnvironment(undefined)).toBeNull();
  });

  it("does not let a tool payload choose the environment", () => {
    const idempotencyKey = "op_" + "a".repeat(64);
    const validated = validateOperatingToolResult(
      {
        status: "completed",
        sourceSystem: "synthetic-lab",
        sourceEnvironment: "production",
        externalAthleteId: "ext-athlete-1",
        eventType: "measurement.recorded",
        eventId: "evt-1",
        idempotencyKey,
        occurredAt: "2026-10-03T12:00:00.000Z",
        subject: "Baseline captured",
        payload: { metric: "sprint", value: 4.5 },
      },
      { executionIdempotencyKey: idempotencyKey, sourceSystem: "synthetic-lab" },
    );
    expect(validated).not.toHaveProperty("sourceEnvironment");
  });

  it("records held intake without identity linking or verification", () => {
    const source = readFileSync(new URL("./evidence-intake.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    const dispatch = readFileSync(new URL("./tool-dispatch.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).toContain("'held'");
    expect(source).toContain("'source_attested'");
    expect(source).toContain("operatingRecomputedPlanHashSql");
    expect(source).toContain("validateOperatingToolResult");
    expect(source).not.toContain("'verified'");
    expect(source).not.toContain("'replayed'");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toContain("linkExternalIdentity");
    expect(source).not.toContain("upsertConsentedIdentity");
    expect(source).not.toContain("ingestAppReport");
    expect(source).not.toContain("athlete_signals");
    expect(source).not.toContain("app_reports");
    expect(source).not.toContain("athlete_delivery_items");
    expect(source).not.toMatch(/evidence_ids\s*=/);
    expect(source).not.toMatch(/sourceEnvironment\s*[:=]\s*"test"/);
    expect(dispatch).not.toMatch(/sourceEnvironment\s*[:=]\s*"test"/);
    expect(dispatch).toContain("SOURCE_ENVIRONMENTS");
  });
});
