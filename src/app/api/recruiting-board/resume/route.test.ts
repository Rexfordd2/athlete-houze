import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryOwnershipStore,
  defaultScopeForRelationship,
  getOwnershipStore,
  useOwnershipStoreForTests,
} from "@/lib/auth";
import { GET } from "./route";

const authMock = vi.fn();
const sessionsByAthlete = new Map<string, string>();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

vi.mock("@/lib/auth/authenticated-session-owner", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/auth/authenticated-session-owner")
  >("@/lib/auth/authenticated-session-owner");
  return { ...actual, findLatestSessionIdForAuthenticatedOwner: vi.fn(async () => null) };
});

vi.mock("@/lib/recruiting-board/get-session-store", () => {
  const session = (id: string) => ({
    id,
    status: "pending",
    stage: "queued",
    package: null,
    verifications: [],
    weeklyTracker: null,
    targetStatuses: {},
    enginePublicError: null,
    error: null,
    isDevDemo: false,
    intake: { athleteId: "intake-athlete", position: "PG", desiredLevels: [] },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return {
    getRecruitingSessionStore: () => ({
      listRecentSessions: async ({ athleteId }: { athleteId?: string }) => {
        const id = athleteId ? sessionsByAthlete.get(athleteId) : undefined;
        return id ? [{ id }] : [];
      },
      loadSession: async (id: string) => session(id),
      getSession: async (id: string) => session(id),
    }),
  };
});

const BASKETBALL_SESSION = "77777777-7777-4777-8777-777777777777";

async function seedGuardian() {
  const store = getOwnershipStore();
  const guardian = await store.insertUser({
    email: "guardian@users.internal.athletehouze",
    fullName: "Guardian",
    clerkSubject: "user_guardian",
  });
  const athletes = [];
  for (const displayName of ["Football Athlete", "Basketball Athlete"]) {
    const athlete = await store.insertAthlete({ userId: guardian.id, displayName, gradYear: 2028 });
    await store.insertRelationship({
      athleteId: athlete.id,
      userId: guardian.id,
      relationshipType: "guardian",
      permissionScope: defaultScopeForRelationship("guardian"),
      status: "active",
      createdByUserId: guardian.id,
    });
    athletes.push(athlete);
  }
  const [football, basketball] = athletes as [(typeof athletes)[0], (typeof athletes)[0]];
  await store.updateRecruitingSessionAthleteId(BASKETBALL_SESSION, basketball.id);
  sessionsByAthlete.set(basketball.id, BASKETBALL_SESSION);
  return { store, guardian, football, basketball };
}

const request = () => new Request("https://preview.test/api/recruiting-board/resume");

describe("GET /api/recruiting-board/resume without a sessionId", () => {
  beforeEach(() => {
    authMock.mockReset();
    sessionsByAthlete.clear();
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
  });

  it("keeps 404 for a signed-out caller", async () => {
    authMock.mockResolvedValue({ userId: null });
    const res = await GET(request());
    expect(res.status).toBe(404);
  });

  it("answers 200 with a null sessionId when the active athlete has no board", async () => {
    const { store, guardian, football } = await seedGuardian();
    await store.setActiveAthleteId(guardian.id, football.id);
    authMock.mockResolvedValue({ userId: "user_guardian" });

    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sessionId: null });
  });

  it("resumes only the active athlete's board", async () => {
    const { store, guardian, basketball } = await seedGuardian();
    await store.setActiveAthleteId(guardian.id, basketball.id);
    authMock.mockResolvedValue({ userId: "user_guardian" });

    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(((await res.json()) as { sessionId?: string }).sessionId).toBe(BASKETBALL_SESSION);
  });
});
