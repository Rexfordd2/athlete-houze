import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OperatingLeaseError, prepareWorkerId } from "./execution-lease";

describe("operating execution leases", () => {
  it("accepts only bounded operational worker ids", () => {
    expect(prepareWorkerId(" worker-a:1 ")).toBe("worker-a:1");
    expect(prepareWorkerId("worker_1.region")).toBe("worker_1.region");
    for (const workerId of ["", " ", "worker 1", "x".repeat(129), "sk-test-abcdefghij", "pk_live_abcdef1234"]) {
      expect(() => prepareWorkerId(workerId)).toThrow(OperatingLeaseError);
    }
  });

  it("claims in one statement and does not execute", () => {
    const source = readFileSync(new URL("./execution-lease.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).toContain("FOR UPDATE OF j SKIP LOCKED");
    expect(source).toContain("attempt_count = jobs.attempt_count + 1");
    expect(source).toContain("state = 'running'");
    expect(source).toContain("state = 'authorized'");
    expect(source).toContain("ORDER BY j.created_at ASC");
    expect(source).toContain("heartbeat_at = now()");
    expect(source).not.toMatch(/now\?:/);
    expect(source).not.toContain("timestamptz");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/openai|AIProvider|fetch\s*\(|\btool\s*\(/i);
    expect(source).not.toContain("waiting_external");
    expect(source).not.toContain("retry_scheduled");
    expect(source).not.toContain("'completed'");
    expect(source).not.toContain("evidence_receipts");
    expect(source).not.toContain("athlete_delivery_items");
  });
});
