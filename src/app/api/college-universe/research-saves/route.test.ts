import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const requireApiAthleteRead = vi.fn();
const requireApiAthleteWrite = vi.fn();
const listResearch = vi.fn();
const saveResearch = vi.fn();
const deleteResearch = vi.fn();
const getInstitutionByPublicKey = vi.fn();

vi.mock("@/lib/auth/api-guards", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/api-guards")>(
    "@/lib/auth/api-guards",
  );
  return {
    ...actual,
    requireApiAthleteRead: (...args: unknown[]) => requireApiAthleteRead(...args),
    requireApiAthleteWrite: (...args: unknown[]) => requireApiAthleteWrite(...args),
  };
});

vi.mock("@/lib/college-universe/get-store", () => ({
  getCollegeUniverseStore: () => ({
    listResearch,
    saveResearch,
    deleteResearch,
    getInstitutionByPublicKey,
  }),
}));

import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { GET, POST } from "./route";

const ATHLETE = "cccccccc-dddd-4eee-8fff-000000000001";
const OTHER = "dddddddd-eeee-4fff-8aaa-000000000002";

function access(activeAthleteId: string) {
  return {
    user: {
      id: "user-1",
      clerkSubject: "clerk-subject",
      activeAthleteId,
    },
  };
}

describe("research saves route", () => {
  beforeEach(() => {
    requireApiAthleteRead.mockReset();
    requireApiAthleteWrite.mockReset();
    listResearch.mockReset();
    saveResearch.mockReset();
    deleteResearch.mockReset();
    getInstitutionByPublicKey.mockReset();
    getInstitutionByPublicKey.mockResolvedValue({ officialName: "State" });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when the athlete id is missing", async () => {
    const response = await GET(new Request("https://athletehouze.com/api/college-universe/research-saves"));
    expect(response.status).toBe(400);
    expect(requireApiAthleteRead).not.toHaveBeenCalled();
  });

  it("returns 409 when the requested athlete is no longer active", async () => {
    requireApiAthleteRead.mockResolvedValue(access(OTHER));
    const response = await GET(
      new Request(
        `https://athletehouze.com/api/college-universe/research-saves?athleteId=${ATHLETE}`,
      ),
    );
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.code).toBe("STALE_ATHLETE");
    expect(body.saves).toBeUndefined();
    expect(listResearch).not.toHaveBeenCalled();
  });

  it("hides a revoked or disallowed coach write as not found", async () => {
    requireApiAthleteWrite.mockRejectedValue(new OwnershipAuthorizationError());
    const response = await POST(
      new Request("https://athletehouze.com/api/college-universe/research-saves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          athleteId: ATHLETE,
          institutionPublicKey: "school",
          listKind: "shortlist",
        }),
      }),
    );
    expect(response.status).toBe(404);
    expect(saveResearch).not.toHaveBeenCalled();
  });

  it("lists only the active athlete's saves", async () => {
    requireApiAthleteRead.mockResolvedValue(access(ATHLETE));
    listResearch.mockResolvedValue([
      {
        institutionPublicKey: "school",
        listKind: "shortlist",
        athleteId: ATHLETE,
        createdAt: "2026-10-18T00:00:00.000Z",
      },
    ]);
    const response = await GET(
      new Request(
        `https://athletehouze.com/api/college-universe/research-saves?athleteId=${ATHLETE}`,
      ),
    );
    expect(response.status).toBe(200);
    expect(listResearch).toHaveBeenCalledWith("clerk-subject", ATHLETE);
    const body = await response.json();
    expect(body.saves).toHaveLength(1);
    expect(body.athleteId).toBe(ATHLETE);
  });

  it("drops a legacy null save even if the store returns it", async () => {
    requireApiAthleteRead.mockResolvedValue(access(ATHLETE));
    listResearch.mockResolvedValue([
      {
        institutionPublicKey: "legacy-school",
        listKind: "shortlist",
        athleteId: null,
        createdAt: "2026-10-18T00:00:00.000Z",
      },
      {
        institutionPublicKey: "school",
        listKind: "shortlist",
        athleteId: ATHLETE,
        createdAt: "2026-10-18T00:00:00.000Z",
      },
    ]);
    const response = await GET(
      new Request(
        `https://athletehouze.com/api/college-universe/research-saves?athleteId=${ATHLETE}`,
      ),
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.saves).toEqual([
      expect.objectContaining({ institutionPublicKey: "school", athleteId: ATHLETE }),
    ]);
  });

  it("returns an idempotent success when a concurrent insert conflicts", async () => {
    requireApiAthleteWrite.mockResolvedValue(access(ATHLETE));
    saveResearch.mockRejectedValue(Object.assign(new Error("duplicate key"), { code: "23505" }));
    const response = await POST(
      new Request("https://athletehouze.com/api/college-universe/research-saves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          athleteId: ATHLETE,
          institutionPublicKey: "school",
          listKind: "shortlist",
        }),
      }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ saved: true, created: false, idempotent: true, athleteId: ATHLETE });
  });

  it("refuses a write when the active athlete changes before the save", async () => {
    requireApiAthleteWrite
      .mockResolvedValueOnce(access(ATHLETE))
      .mockResolvedValueOnce(access(OTHER));
    const response = await POST(
      new Request("https://athletehouze.com/api/college-universe/research-saves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          athleteId: ATHLETE,
          institutionPublicKey: "school",
          listKind: "shortlist",
        }),
      }),
    );
    expect(response.status).toBe(409);
    expect(saveResearch).not.toHaveBeenCalled();
  });
});
