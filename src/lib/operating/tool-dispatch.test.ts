import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  canonicalOperatingToolResult,
  operatingExecutionIdempotencyCanonical,
  operatingExecutionIdempotencyKey,
  operatingToolResultIntegrityHash,
  validateOperatingToolResult,
  type ValidatedExternalToolResult,
} from "./tool-dispatch";

const baseKey = {
  jobId: "4f5a0c2e-1c3b-4d8e-9a11-6b2c0d7e8f90",
  taskType: "baseline_measurement",
  planHash: "cbd44ddde12af3e58f1daac58659df79a4a587255da68a1e0c15629935548e01",
  proposalVersion: 1,
};

function result(overrides: Partial<ValidatedExternalToolResult> = {}): ValidatedExternalToolResult {
  return {
    status: "completed",
    sourceSystem: "synthetic-lab",
    externalAthleteId: "ext-athlete-1",
    eventType: "measurement.recorded",
    eventId: "evt-1",
    idempotencyKey: "op_" + "a".repeat(64),
    occurredAt: "2026-10-03T12:00:00.000Z",
    subject: "Baseline captured",
    payload: { metric: "sprint", value: 4.5 },
    units: { sprint: "seconds" },
    ...overrides,
  };
}

describe("operating tool dispatch", () => {
  it("builds a stable execution key that excludes attempt and worker", () => {
    const key = operatingExecutionIdempotencyKey(baseKey);
    const canonical = JSON.parse(operatingExecutionIdempotencyCanonical(baseKey)) as Record<string, unknown>;
    expect(key).toBe(operatingExecutionIdempotencyKey(baseKey));
    expect(key).toMatch(/^op_[0-9a-f]{64}$/);
    expect(Object.keys(canonical)).toEqual(["version", "jobId", "taskType", "planHash", "proposalVersion"]);
    expect(canonical).not.toHaveProperty("attempt");
    expect(canonical).not.toHaveProperty("workerId");
    expect(operatingExecutionIdempotencyCanonical(baseKey)).not.toContain("attempt");
    expect(operatingExecutionIdempotencyKey({ ...baseKey, jobId: "5f5a0c2e-1c3b-4d8e-9a11-6b2c0d7e8f91" })).not.toBe(key);
    expect(operatingExecutionIdempotencyKey({ ...baseKey, taskType: "outbound_communication" })).not.toBe(key);
    expect(operatingExecutionIdempotencyKey({ ...baseKey, planHash: "d".repeat(64) })).not.toBe(key);
    expect(operatingExecutionIdempotencyKey({ ...baseKey, proposalVersion: 2 })).not.toBe(key);
  });

  it("hashes the full redacted result and ignores object key order only", () => {
    const first = result({
      payload: { b: 1, a: { d: true, c: "ok" } },
      units: { z: "seconds", a: "meters" },
    });
    const reordered = result({
      payload: { a: { c: "ok", d: true }, b: 1 },
      units: { a: "meters", z: "seconds" },
    });
    expect(operatingToolResultIntegrityHash(first)).toBe(operatingToolResultIntegrityHash(reordered));
    expect(canonicalOperatingToolResult(first)).toBe(canonicalOperatingToolResult(reordered));
    expect(operatingToolResultIntegrityHash(result({ payload: { metric: "sprint", value: 4.6 } }))).not.toBe(
      operatingToolResultIntegrityHash(first),
    );
    expect(operatingToolResultIntegrityHash(result({ subject: "Changed subject" }))).not.toBe(
      operatingToolResultIntegrityHash(first),
    );
    expect(operatingToolResultIntegrityHash(result({ occurredAt: "2026-10-03T12:00:01.000Z" }))).not.toBe(
      operatingToolResultIntegrityHash(first),
    );
    expect(operatingToolResultIntegrityHash(result({ eventId: "evt-2" }))).not.toBe(
      operatingToolResultIntegrityHash(first),
    );
    expect(canonicalOperatingToolResult(first)).toContain("\"units\"");
    expect(canonicalOperatingToolResult(first)).toContain("\"payload\"");
    expect(canonicalOperatingToolResult(first)).toContain("\"subject\"");
    expect(canonicalOperatingToolResult(first)).toContain("\"occurredAt\"");
  });

  it("rejects malformed tool output and redacts secrets before hashing", () => {
    const idempotencyKey = "op_" + "b".repeat(64);
    const expected = { executionIdempotencyKey: idempotencyKey, sourceSystem: "synthetic-lab" };
    const raw = {
      status: "completed",
      sourceSystem: "synthetic-lab",
      externalAthleteId: "ext-athlete-1",
      eventType: "measurement.recorded",
      eventId: "evt-1",
      idempotencyKey,
      occurredAt: "2026-10-03T12:00:00.000Z",
      subject: "Baseline Bearer abcdefghijklmnop",
      payload: {
        note: "token sk-test-abcdefghij",
        api_key: "pk_live_abcdef1234",
        metric: "sprint",
      },
      units: { sprint: "seconds" },
    };
    const validated = validateOperatingToolResult(raw, expected);
    expect(validated?.subject).toBe("Baseline [redacted]");
    expect(JSON.stringify(validated)).not.toContain("Bearer abc");
    expect(JSON.stringify(validated)).not.toContain("sk-test-");
    expect(JSON.stringify(validated)).not.toContain("pk_live_");
    expect(validated && operatingToolResultIntegrityHash(validated)).toMatch(/^[0-9a-f]{64}$/);
    expect(validateOperatingToolResult({ ...raw, idempotencyKey: "op_" + "c".repeat(64) }, expected)).toBeNull();
    expect(validateOperatingToolResult({ ...raw, sourceSystem: "other-lab" }, expected)).toBeNull();
    expect(validateOperatingToolResult({ ...raw, occurredAt: "not-a-time" }, expected)).toBeNull();
    expect(validateOperatingToolResult({ ...raw, payload: ["nope"] }, expected)).toBeNull();
    expect(validateOperatingToolResult({ ...raw, status: "failed" }, expected)).toBeNull();
  });

  it("keeps dispatch intent and finalization in separate statements", () => {
    const source = readFileSync(new URL("./tool-dispatch.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).toContain("dispatch_started");
    expect(source).toContain("waiting_external");
    expect(source).toContain("'held'");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/openai|AIProvider|fetch\s*\(/i);
    expect(source).not.toContain("acceptExternalEvidence");
    expect(source).not.toContain("'verified'");
    expect(source).not.toContain("'replayed'");
    expect(source).not.toContain("retry_scheduled");
    expect(source).not.toContain("athlete_delivery_items");
    expect(source).not.toContain("athlete_signals");
    expect(source).not.toContain("app_reports");
    expect(source).not.toMatch(/evidence_ids\s*=/);
    expect(source).toContain("executionIdempotencyKey");
    expect(source.indexOf("await adapter.invoke")).toBeGreaterThan(
      source.indexOf("const prepared = await prepareOperatingToolDispatch"),
    );
  });
});
