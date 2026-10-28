import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const completeVantaConnect = vi.fn();

vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/lib/intelligence-spine", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/intelligence-spine")>();
  return {
    ...actual,
    completeVantaConnect: (...args: unknown[]) => completeVantaConnect(...args),
  };
});

import { POST } from "./route";

const SECRET = "vanta-link-test-secret";
const VANTA_USER = "33333333-3333-4333-8333-333333333333";
const ORIGINAL_ENV = { ...process.env };

function signed(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  const raw = JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", SECRET).update(`${ts}.`).update(raw).digest("hex");
  return new Request("https://athletehouze.test/api/integrations/vanta/complete-link", {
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

describe("POST /api/integrations/vanta/complete-link", () => {
  beforeEach(() => {
    completeVantaConnect.mockReset();
    completeVantaConnect.mockResolvedValue({
      ok: true,
      athleteId: "00000000-0000-4000-8000-000000000001",
      identityId: "identity-1",
      reattachedCount: 0,
    });
    process.env.APP_REPORT_HMAC_SECRET = SECRET;
    delete process.env.APP_REPORT_TOKEN;
    delete process.env.APP_REPORT_HMAC_SECRET_VANTA;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  const valid = { connectCode: "AHVA-ABCD-EFGH", externalAthleteId: VANTA_USER, athleteConsent: true };

  it("links a signed request carrying the athlete's consent", async () => {
    const res = await POST(signed(valid));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: "linked", identityId: "identity-1", backfillConsented: false });
    expect(body).not.toHaveProperty("athleteId");
    expect(completeVantaConnect).toHaveBeenCalledWith(
      {},
      { connectCode: valid.connectCode, externalAthleteId: VANTA_USER, backfillConsented: false },
    );
  });

  it("rejects an unsigned request", async () => {
    const res = await POST(
      new Request("https://athletehouze.test/api/integrations/vanta/complete-link", {
        method: "POST",
        body: JSON.stringify(valid),
      }),
    );
    expect(res.status).toBe(401);
    expect(completeVantaConnect).not.toHaveBeenCalled();
  });

  it("rejects NIL Roster-scoped credentials", async () => {
    const res = await POST(signed(valid, { "x-ah-source": "nil_roster" }));
    expect(res.status).toBe(401);
    expect(completeVantaConnect).not.toHaveBeenCalled();
  });

  it("rejects a claimed Houze athleteId and missing consent", async () => {
    const claimed = await POST(signed({ ...valid, athleteId: "00000000-0000-4000-8000-000000000009" }));
    expect(claimed.status).toBe(400);
    const noConsent = await POST(signed({ ...valid, athleteConsent: false }));
    expect(noConsent.status).toBe(400);
    expect(completeVantaConnect).not.toHaveBeenCalled();
  });

  it("maps a conflicting identity to 409 and an expired code to 410", async () => {
    completeVantaConnect.mockResolvedValueOnce({ ok: false, errorCode: "IDENTITY_CONFLICT" });
    expect((await POST(signed(valid))).status).toBe(409);
    completeVantaConnect.mockResolvedValueOnce({ ok: false, errorCode: "CONNECT_CODE_EXPIRED" });
    expect((await POST(signed(valid))).status).toBe(410);
  });
});
