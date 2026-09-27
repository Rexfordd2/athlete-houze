import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { waitForReleasedHealth } from "../../../scripts/verify-production-release.mjs";

const EXPECTED = "51fccdbafc093bee091e7e0925825032946bb63a";
const PREVIOUS = "8553295df9cf1495fc2587c623bd9fa5c3684b34";

function jsonResponse(status: number, body: unknown, statusText = "OK") {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    text: async () => JSON.stringify(body),
  };
}

describe("production release smoke convergence", () => {
  it("retries an HTTP 200 that still reports the previous release SHA", async () => {
    const seen: string[] = [];
    const logs: string[] = [];
    let calls = 0;
    const fetchImpl = async (url: string) => {
      calls += 1;
      seen.push(url);
      if (calls === 1) {
        return jsonResponse(200, { releaseSha: PREVIOUS, ok: true });
      }
      return jsonResponse(200, { releaseSha: EXPECTED, ok: true });
    };
    let waits = 0;

    const health = await waitForReleasedHealth({
      base: "https://athletehouze.com",
      expectedSha: EXPECTED,
      fetchImpl,
      pause: async () => {
        waits += 1;
      },
      log: (line: string) => logs.push(line),
      now: () => 1000 + calls,
    });

    expect(health.releaseSha).toBe(EXPECTED);
    expect(calls).toBe(2);
    expect(waits).toBe(1);
    expect(logs).toEqual([
      `observed releaseSha=${PREVIOUS} status=200 OK`,
    ]);
    expect(seen[0]).not.toBe(seen[1]);
  });

  it("reports the expected SHA, the last observed SHA, and the last HTTP result after the poll window", async () => {
    let calls = 0;
    await expect(
      waitForReleasedHealth({
        base: "https://athletehouze.com",
        expectedSha: EXPECTED,
        attempts: 3,
        fetchImpl: async () => {
          calls += 1;
          return jsonResponse(200, { releaseSha: PREVIOUS, ok: true });
        },
        pause: async () => undefined,
        log: () => undefined,
        now: () => calls,
      }),
    ).rejects.toThrow(
      `Health check did not converge: expected ${EXPECTED}, last observed ${PREVIOUS}, last HTTP 200 OK`,
    );
    expect(calls).toBe(3);
  });

  it("does not accept the first successful HTTP response before the release SHA matches", () => {
    const workflow = readFileSync(
      path.join(process.cwd(), ".github/workflows/deploy-production.yml"),
      "utf8",
    );
    const smoke = readFileSync(
      path.join(process.cwd(), "scripts/verify-production-release.mjs"),
      "utf8",
    );
    expect(workflow).toContain("run: node scripts/verify-production-release.mjs");
    expect(workflow).not.toContain("if (response.ok) return body");
    expect(workflow).not.toContain("Health check release mismatch");
    const acceptAt = smoke.indexOf("if (health?.releaseSha === expectedSha) return health;");
    const okAt = smoke.indexOf("if (response.ok)");
    expect(okAt).toBeGreaterThan(-1);
    expect(acceptAt).toBeGreaterThan(okAt);
    expect(smoke).toContain("for (let attempt = 1; attempt <= attempts; attempt += 1)");
    expect(smoke).toContain("last observed");
  });
});
