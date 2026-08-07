/**
 * Intelligence API must map missing/inaccessible athletes to existence-hiding
 * 404. Previously, unauthorized audit inserts wrote request athlete IDs into a
 * FK column and failed for nonexistent athletes, leaking as HTTP 500.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const requireApiAthleteRead = vi.fn();
const assembleAthleteIntelligence = vi.fn();

vi.mock("@/lib/auth/api-guards", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/api-guards")>(
    "@/lib/auth/api-guards",
  );
  return {
    ...actual,
    requireApiAthleteRead: (...args: unknown[]) => requireApiAthleteRead(...args),
  };
});

vi.mock("@/lib/intelligence-spine", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/intelligence-spine")
  >("@/lib/intelligence-spine");
  return {
    ...actual,
    assembleAthleteIntelligence: (...args: unknown[]) =>
      assembleAthleteIntelligence(...args),
  };
});

vi.mock("@/db/client", () => ({
  db: {},
}));

import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { GET } from "./route";

const NONEXISTENT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const UNAUTHORIZED = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
const OWNED = "cccccccc-dddd-4eee-8fff-000000000001";

function ctx(athleteId: string) {
  return { params: Promise.resolve({ athleteId }) };
}

function req(athleteId: string, role?: string) {
  const url = new URL(
    `https://athletehouze.com/api/athletes/${athleteId}/intelligence`,
  );
  if (role) url.searchParams.set("role", role);
  return new Request(url);
}

describe("GET /api/athletes/[athleteId]/intelligence authorization mapping", () => {
  beforeEach(() => {
    requireApiAthleteRead.mockReset();
    assembleAthleteIntelligence.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns indistinguishable 404 for a nonexistent athlete", async () => {
    requireApiAthleteRead.mockRejectedValue(new OwnershipAuthorizationError());
    const res = await GET(req(NONEXISTENT), ctx(NONEXISTENT));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ error: "Not found" });
    expect(JSON.stringify(body)).not.toMatch(/assemble|stack|sql|athlete/i);
    expect(assembleAthleteIntelligence).not.toHaveBeenCalled();
  });

  it("returns the same 404 shape for an unauthorized existing athlete", async () => {
    requireApiAthleteRead.mockRejectedValue(new OwnershipAuthorizationError());
    const missing = await GET(req(NONEXISTENT), ctx(NONEXISTENT));
    const denied = await GET(req(UNAUTHORIZED), ctx(UNAUTHORIZED));
    expect(missing.status).toBe(404);
    expect(denied.status).toBe(404);
    expect(await missing.json()).toEqual(await denied.json());
    expect(assembleAthleteIntelligence).not.toHaveBeenCalled();
  });

  it("returns the intelligence bundle for an authorized owned athlete", async () => {
    requireApiAthleteRead.mockResolvedValue({
      user: { id: "user-1" },
      relationship: { athleteId: OWNED },
      effectiveScope: { read: ["journey"], write: [] },
    });
    assembleAthleteIntelligence.mockResolvedValue({
      athleteId: OWNED,
      displayName: "Owned",
      evidenceVersion: "v0",
      reports: [],
      sync: [],
      graph: {},
      passport: {},
      momentum: {},
      autopilot: {},
      briefs: [],
      ai: { used: false, fallbackReason: null, stale: false },
      states: { empty: true, partial: false },
    });

    const res = await GET(req(OWNED), ctx(OWNED));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.athleteId).toBe(OWNED);
    expect(body.displayName).toBe("Owned");
    expect(requireApiAthleteRead).toHaveBeenCalledWith(OWNED, "journey");
    expect(assembleAthleteIntelligence).toHaveBeenCalledOnce();
  });

  it("keeps genuine assembly failures as controlled 500", async () => {
    requireApiAthleteRead.mockResolvedValue({
      user: { id: "user-1" },
      relationship: { athleteId: OWNED },
      effectiveScope: { read: ["journey"], write: [] },
    });
    assembleAthleteIntelligence.mockRejectedValue(
      new Error("spine graph exploded"),
    );

    const res = await GET(req(OWNED), ctx(OWNED));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: "Failed to assemble intelligence" });
    expect(JSON.stringify(body)).not.toContain("spine graph exploded");
    expect(JSON.stringify(body)).not.toMatch(/at .*\(.*:\d+:\d+\)/);
  });

  it("does not disclose identifiers or SQL detail on auth denial", async () => {
    requireApiAthleteRead.mockRejectedValue(
      Object.assign(new Error('insert into "ownership_audit_events" violates foreign key'), {
        name: "OwnershipAuthorizationError",
      }),
    );
    const res = await GET(req(NONEXISTENT), ctx(NONEXISTENT));
    const text = await res.text();
    expect(res.status).toBe(404);
    expect(text).toBe(JSON.stringify({ error: "Not found" }));
    expect(text).not.toContain(NONEXISTENT);
    expect(text).not.toContain("foreign key");
    expect(text).not.toContain("ownership_audit");
  });

  it("rejects invalid role before authorization", async () => {
    const res = await GET(req(OWNED, "not-a-role"), ctx(OWNED));
    expect(res.status).toBe(400);
    expect(requireApiAthleteRead).not.toHaveBeenCalled();
  });
});
