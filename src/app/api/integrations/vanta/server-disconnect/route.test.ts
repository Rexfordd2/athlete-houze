import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const disconnectVantaByExternalId = vi.fn();

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/intelligence-spine", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/intelligence-spine")>();
  return {
    ...actual,
    disconnectVantaByExternalId: (...args: unknown[]) => disconnectVantaByExternalId(...args),
  };
});

import { POST } from "./route";

const SECRET = "vanta-disconnect-test-secret";
const VANTA_USER = "33333333-3333-4333-8333-333333333333";
const ORIGINAL_ENV = { ...process.env };
const URL_ = "https://athletehouze.test/api/integrations/vanta/server-disconnect";

function signed(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  const raw = JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", SECRET).update(`${ts}.`).update(raw).digest("hex");
  return new Request(URL_, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-ah-timestamp": String(ts),
      "x-ah-signature": `sha256=${sig}`,
      ...headers,
    },
    body: raw,
  });
}

describe("POST /api/integrations/vanta/server-disconnect", () => {
  beforeEach(() => {
    disconnectVantaByExternalId.mockReset();
    disconnectVantaByExternalId.mockResolvedValue({ disconnected: 1 });
    process.env.APP_REPORT_HMAC_SECRET = SECRET;
    delete process.env.APP_REPORT_TOKEN;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("disconnects the signed Vanta user id", async () => {
    const res = await POST(signed({ externalAthleteId: VANTA_USER }, { "x-ah-source": "vanta" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "disconnected" });
    expect(disconnectVantaByExternalId).toHaveBeenCalledWith({}, VANTA_USER);
  });

  it("answers the same when no link existed", async () => {
    disconnectVantaByExternalId.mockResolvedValueOnce({ disconnected: 0 });
    const res = await POST(signed({ externalAthleteId: VANTA_USER }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "disconnected" });
  });

  it("rejects unsigned requests and NIL Roster-scoped credentials", async () => {
    const unsigned = await POST(
      new Request(URL_, { method: "POST", body: JSON.stringify({ externalAthleteId: VANTA_USER }) }),
    );
    expect(unsigned.status).toBe(401);
    const nil = await POST(signed({ externalAthleteId: VANTA_USER }, { "x-ah-source": "nil_roster" }));
    expect(nil.status).toBe(401);
    expect(disconnectVantaByExternalId).not.toHaveBeenCalled();
  });

  it("rejects a claimed Houze athlete id or a non-uuid source id", async () => {
    const claimed = await POST(
      signed({ externalAthleteId: VANTA_USER, athleteId: "00000000-0000-4000-8000-000000000009" }),
    );
    expect(claimed.status).toBe(400);
    const bad = await POST(signed({ externalAthleteId: "vanta-canary-0001" }));
    expect(bad.status).toBe(400);
    expect(disconnectVantaByExternalId).not.toHaveBeenCalled();
  });
});
