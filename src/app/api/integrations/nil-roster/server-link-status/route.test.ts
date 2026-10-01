import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ config: vi.fn(), rows: vi.fn() }));
vi.mock("@/lib/recruiting-transfer/application", () => ({ recruitingTransferApplicationConfig: mock.config }));
vi.mock("@/db/client", () => ({ db: { select: () => ({ from: () => ({ where: () => ({ limit: mock.rows }) }) }) } }));
import { signAppReportBody } from "@/lib/intelligence-spine/auth";
import { POST } from "./route";
const externalAthleteId = "22222222-2222-4222-8222-222222222222";
function request(body: object, signed = true) {
  const raw = JSON.stringify(body); const timestamp = Math.floor(Date.now() / 1000);
  return new Request("http://localhost/api/integrations/nil-roster/server-link-status", { method: "POST", headers: { "x-ah-source": "nil_roster", "x-ah-timestamp": String(timestamp), "x-ah-signature": signed ? `sha256=${signAppReportBody(raw, timestamp, "local-test")}` : "bad" }, body: raw });
}
describe("NIL pairing lost-ACK reconciliation", () => {
  beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("APP_REPORT_HMAC_SECRET_NIL_ROSTER", "local-test"); mock.config.mockReturnValue({}); mock.rows.mockResolvedValue([]); });
  it("returns existing linked identity only after scoped HMAC", async () => {
    mock.rows.mockResolvedValue([{ athleteId: "11111111-1111-4111-8111-111111111111", identityId: "33333333-3333-4333-8333-333333333333", externalAthleteId }]);
    const response = await POST(request({ externalAthleteId }));
    expect(response.status).toBe(200); expect((await response.json()).status).toBe("linked");
  });
  it("refuses unsigned callers and client-claimed Houze ownership", async () => {
    expect((await POST(request({ externalAthleteId }, false))).status).toBe(401);
    expect((await POST(request({ externalAthleteId, athleteId: externalAthleteId }))).status).toBe(400);
    expect(mock.rows).not.toHaveBeenCalled();
  });
  it("returns not_linked without inventing a binding and stays disabled outside local mode", async () => {
    expect(await (await POST(request({ externalAthleteId }))).json()).toEqual({ status: "not_linked" });
    mock.config.mockImplementation(() => { throw new Error("disabled"); });
    expect((await POST(request({ externalAthleteId }))).status).toBe(503);
  });
});
