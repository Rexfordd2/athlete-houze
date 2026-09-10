import { describe, expect, it } from "vitest";
import { readPreviewHealthIdentity } from "./preview-smoke";

const SHA = "b7e6eaa72e388602cd30e55ce999f9fd0944527b";
const OTHER = "83bd538cadd38612f8ba9f69076c735e03659344";

function payload(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    ok: true,
    status: "healthy",
    appMode: "preview",
    dbConfigured: true,
    dbReachable: true,
    releaseSha: SHA,
    ...overrides,
  });
}

describe("preview smoke health identity", () => {
  it("accepts preview mode, a reachable DB, and the exact built SHA", () => {
    const result = readPreviewHealthIdentity(payload(), SHA);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.identity.releaseSha).toBe(SHA);
      expect(result.identity.appMode).toBe("preview");
    }
  });

  it("rejects a 200 payload that is the wrong revision", () => {
    const result = readPreviewHealthIdentity(payload({ releaseSha: OTHER }), SHA);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("does not match this checkout");
    }
  });

  it("rejects a missing SHA even when the database is reachable", () => {
    const result = readPreviewHealthIdentity(
      payload({ releaseSha: null }),
      SHA,
    );
    expect(result.ok).toBe(false);
  });

  it("rejects production appMode", () => {
    const result = readPreviewHealthIdentity(
      payload({ appMode: "production" }),
      SHA,
    );
    expect(result.ok).toBe(false);
  });
});
