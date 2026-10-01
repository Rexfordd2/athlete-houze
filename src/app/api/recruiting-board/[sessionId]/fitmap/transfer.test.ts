import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ authorize: vi.fn(), getSession: vi.fn(), save: vi.fn(), enabled: vi.fn(() => true) }));
vi.mock("@/lib/auth/api-guards", () => ({ requireApiOwnedSession: mocks.authorize, ownershipErrorResponse: () => Response.json({ error: "Not found" }, { status: 404 }), schemaNotReadyJsonResponse: () => Response.json({}, { status: 503 }) }));
vi.mock("@/lib/dev/mvp-guards", () => ({ assertRecruitingBoardAthleteMutationsAllowed: vi.fn(), redactErrorForClient: () => "Could not save" }));
vi.mock("@/lib/recruiting-board/get-session-store", () => ({ getRecruitingSessionStore: () => ({ getSession: mocks.getSession }) }));
vi.mock("@/lib/recruiting-transfer/application", () => ({ recruitingTransferApplicationEnabled: mocks.enabled, saveFitMapDecisionAndTransfer: mocks.save }));
vi.mock("@/lib/fitmap/get-decision-store", () => ({ getFitMapDecisionStore: vi.fn() }));
import { PATCH } from "./route";
const sessionId = "11111111-1111-4111-8111-111111111111";
const athleteId = "22222222-2222-4222-8222-222222222222";
function request(body: object) { return new Request(`http://localhost/api/recruiting-board/${sessionId}/fitmap`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); }
describe("authenticated FitMap HTTP transfer hook", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.authorize.mockResolvedValue({ userId: "owned-user", athleteId, via: "ownership" }); mocks.getSession.mockResolvedValue({ id: sessionId }); mocks.save.mockResolvedValue({ decision: { decision: "keep" }, recruitingTransfer: { status: "delivered" } }); });
  it("passes server-authorized identity to the application transaction", async () => {
    const req = request({ targetId: "target:01", decision: "keep" });
    const result = await PATCH(req, { params: Promise.resolve({ sessionId }) });
    expect(result.status).toBe(200);
    expect(mocks.authorize).toHaveBeenCalledWith(sessionId, "write", req);
    expect(mocks.save.mock.calls[0][0].access.athleteId).toBe(athleteId);
    expect((await result.json()).recruitingTransfer.status).toBe("delivered");
  });
  it("does not fetch or transfer another account's board after authorization denial", async () => {
    mocks.authorize.mockRejectedValue(new Error("forbidden"));
    const result = await PATCH(request({ targetId: "target:01", decision: "keep" }), { params: Promise.resolve({ sessionId }) });
    expect(result.status).toBe(404); expect(mocks.getSession).not.toHaveBeenCalled(); expect(mocks.save).not.toHaveBeenCalled();
  });
  it("rejects client-claimed athlete or NIL identity fields", async () => {
    const result = await PATCH(request({ targetId: "target:01", decision: "keep", athleteId, nilAccountId: athleteId }), { params: Promise.resolve({ sessionId }) });
    expect(result.status).toBe(400); expect(mocks.save).not.toHaveBeenCalled();
  });
});
