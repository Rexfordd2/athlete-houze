/**
 * Focused Save Board / claim stability regressions (Workers Neon HTTP path).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { useOwnershipStoreForTests } from "./ownership-store";
import {
  ClaimValidationError,
  claimAnonymousAthleteBoard,
  createAnonymousAthleteClaim,
} from "./anonymous-claims";
import { getOrCreateAuthenticatedUser } from "./internal-user";
import { AuthenticationRequiredError } from "./identity";
import { claimAndSaveFootballBoardAction } from "@/app/actions/ownership-actions";
import { resetRateLimitBucketsForTests } from "@/lib/security/rate-limit";

const authMock = vi.hoisted(() => vi.fn());
const currentUserMock = vi.hoisted(() => vi.fn());
const recordConsentMock = vi.hoisted(() => vi.fn());

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => currentUserMock(),
}));

vi.mock("@/lib/recruiting-board/load-session-intake-for-claim", () => ({
  loadSessionIntakeForClaim: vi.fn(async (sessionId: string) => ({
    sessionId,
    athleteNameOptional: "Stability Athlete",
    gradYear: "2027",
  })),
}));

vi.mock("@/lib/privacy/legal-documents", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/privacy/legal-documents")
  >("@/lib/privacy/legal-documents");
  return {
    ...actual,
    assertPrivateOnboardingLegalReady: () => ({
      ready: true,
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
      mode: "configured",
    }),
  };
});

vi.mock("@/lib/privacy/consent-record-memory", () => ({
  recordConsentEventMemory: recordConsentMock,
  listMemoryConsentForTests: vi.fn(() => []),
  resetMemoryConsentForTests: vi.fn(),
}));

function store() {
  return createMemoryOwnershipStore();
}

describe("Save Board claim stability", () => {
  beforeEach(() => {
    authMock.mockReset();
    currentUserMock.mockReset();
    recordConsentMock.mockReset();
    resetRateLimitBucketsForTests();
    recordConsentMock.mockReturnValue({
      id: "consent-1",
      policyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
      createdAt: new Date().toISOString(),
    });
    useOwnershipStoreForTests(store());
    process.env.LEGAL_PRIVACY_VERSION = "privacy-test-v1";
    process.env.LEGAL_TERMS_VERSION = "terms-test-v1";
    process.env.LEGAL_APPROVED_AT = "2026-01-01T00:00:00.000Z";
    process.env.LEGAL_APPROVED_BY = "test";
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
  });

  it("authenticated identity comes only from Clerk auth()", async () => {
    const identity = readFileSync(
      path.join(process.cwd(), "src/lib/auth/identity.ts"),
      "utf8",
    );
    expect(identity).toContain("auth()");
    expect(identity).not.toMatch(/DEMO_ATHLETE_ID/);
    authMock.mockResolvedValue({ userId: null });
    await expect(
      claimAndSaveFootballBoardAction({
        sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        claimToken: "x".repeat(24),
        youthPath: false,
        guardianAcknowledged: false,
        unlockAcknowledged: true,
        termsAcknowledged: true,
        privacyNoticeAcknowledged: true,
        ageGate: "thirteen_plus",
        privacyVersion: "privacy-test-v1",
        termsVersion: "terms-test-v1",
        userId: "forged-user",
        athleteId: DEMO_ATHLETE_ID,
      }),
    ).resolves.toMatchObject({ success: false, requiresAuth: true });
  });

  it("anonymous request cannot claim", async () => {
    authMock.mockResolvedValue({ userId: null });
    const s = store();
    useOwnershipStoreForTests(s);
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken: "y".repeat(24),
        recruitingSessionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      }),
    ).rejects.toBeInstanceOf(AuthenticationRequiredError);
  });

  it("one request creates at most one user/athlete/self relationship", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_1" });
    const s = store();
    useOwnershipStoreForTests(s);
    const sessionId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-1",
    });
    const user = await getOrCreateAuthenticatedUser(s);
    const claimed = await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    const rels = await s.listActiveRelationshipsForUser(user.id);
    expect(rels).toHaveLength(1);
    expect(rels[0]?.relationshipType).toBe("athlete_self");
    expect(claimed.athleteId).not.toBe(DEMO_ATHLETE_ID);
    expect(await s.findUserByClerkSubject("stab_user_1")).toBeTruthy();
  });

  it("duplicate server-action submission returns owned result without duplication", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_2" });
    const s = store();
    useOwnershipStoreForTests(s);
    const sessionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-2",
    });
    await getOrCreateAuthenticatedUser(s);
    const first = await claimAndSaveFootballBoardAction({
      sessionId,
      claimToken,
      youthPath: false,
      guardianAcknowledged: false,
      unlockAcknowledged: true,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      ageGate: "thirteen_plus",
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
    });
    const second = await claimAndSaveFootballBoardAction({
      sessionId,
      claimToken,
      youthPath: false,
      guardianAcknowledged: false,
      unlockAcknowledged: true,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      ageGate: "thirteen_plus",
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
    });
    expect(first).toMatchObject({ success: true, owned: true });
    expect(second).toMatchObject({ success: true, owned: true });
    const user = await s.findUserByClerkSubject("stab_user_2");
    const rels = await s.listActiveRelationshipsForUser(user!.id);
    expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
  });

  it("post-persistence consent failure does not undo completed ownership", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_response" });
    const s = store();
    useOwnershipStoreForTests(s);
    const sessionId = "abababab-abab-4bab-8bab-abababababab";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-response",
    });
    await getOrCreateAuthenticatedUser(s);
    const payload = {
      sessionId,
      claimToken,
      youthPath: false,
      guardianAcknowledged: false,
      unlockAcknowledged: true,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      ageGate: "thirteen_plus" as const,
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
    };
    recordConsentMock.mockImplementationOnce(() => {
      throw new Error("response preparation failed");
    });

    await expect(claimAndSaveFootballBoardAction(payload)).resolves.toMatchObject({
      success: true,
      owned: true,
    });

    const user = await s.findUserByClerkSubject("stab_user_response");
    const rels = await s.listActiveRelationshipsForUser(user!.id);
    expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
  });

  it("atomic audit failure rolls back ownership and leaves claim retryable", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_3" });
    const s = store();
    // Neon executes required ownership + audits in one statement. A statement
    // error rolls all writes back; this stub models that failure boundary.
    s.consumeOpenClaimWithOwnership = async () => {
      throw new Error("audit_unavailable");
    };
    useOwnershipStoreForTests(s);
    const sessionId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-3",
    });
    await getOrCreateAuthenticatedUser(s);
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
        gradYear: 2027,
      }),
    ).rejects.toThrow("audit_unavailable");
    const claimRow = await s.findClaimByTokenHash(
      (await import("./ownership-memory-store")).hashClaimToken(claimToken),
    );
    expect(claimRow?.status).toBe("open");
    const user = await s.findUserByClerkSubject("stab_user_3");
    expect(await s.listActiveRelationshipsForUser(user!.id)).toHaveLength(0);
  });

  it("second user cannot claim an already-owned board", async () => {
    const s = store();
    useOwnershipStoreForTests(s);
    const sessionId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    authMock.mockResolvedValue({ userId: "stab_a" });
    await getOrCreateAuthenticatedUser(s);
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-4",
    });
    await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    authMock.mockResolvedValue({ userId: "stab_b" });
    await getOrCreateAuthenticatedUser(s);
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
        gradYear: 2027,
      }),
    ).rejects.toMatchObject({ code: "second_user" });
  });

  it("Workers claim path skips full session select * and Clerk currentUser", () => {
    const action = readFileSync(
      path.join(process.cwd(), "src/lib/auth/claim-and-save-board.ts"),
      "utf8",
    );
    const intake = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/recruiting-board/load-session-intake-for-claim.ts",
      ),
      "utf8",
    );
    const internal = readFileSync(
      path.join(process.cwd(), "src/lib/auth/internal-user.ts"),
      "utf8",
    );
    expect(action).toContain("loadSessionIntakeForClaim");
    expect(action).not.toMatch(/loadSession\(/);
    expect(action).not.toContain("@/lib/privacy/server");
    expect(action).not.toMatch(/from ["']node:fs["']/);
    expect(action).not.toMatch(/from ["']@\/lib\/recruiting-board\/recruiting-engine/);
    expect(intake).toContain("intake_snapshot_json");
    expect(intake).toMatch(/select id, intake_snapshot_json/);
    expect(intake).not.toMatch(/select\s+\*\s+from\s+recruiting_board_sessions/i);
    expect(internal).toContain("isCloudflareWorkersRuntime");
    expect(internal).toContain("currentUser");
    expect(internal).toContain("WebSocketPair");
  });

  it("panel posts claim to dedicated API route instead of football server action", () => {
    const panel = readFileSync(
      path.join(
        process.cwd(),
        "src/components/football/FootballSaveBoardPanel.tsx",
      ),
      "utf8",
    );
    expect(panel).toContain("/api/ownership/claim-save");
    expect(panel).not.toContain("claimAndSaveFootballBoardAction");
    expect(panel).not.toContain("@/app/actions/ownership-actions");
  });

  it("claim API route never maps soft failures to HTTP 503", () => {
    const route = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/ownership/claim-save/route.ts",
      ),
      "utf8",
    );
    expect(route).toContain("claimAndSaveFootballBoard");
    expect(route).not.toMatch(/status:\s*503/);
    expect(route).not.toMatch(/Service Unavailable/i);
    expect(route).not.toMatch(/from ["']@\/lib\/recruiting-board\/recruiting-engine/);
  });

  it("no unbounded retries exist in claim action", () => {
    const action = readFileSync(
      path.join(process.cwd(), "src/lib/auth/claim-and-save-board.ts"),
      "utf8",
    );
    expect(action).not.toMatch(/for\s*\(.*;\s*.*<.*;\s*.*\+\+.*\)\s*\{[\s\S]*claimAnonymous/);
    expect(action).not.toMatch(/while\s*\(/);
  });

  it("does not emit HTTP 503 from the claim action body", () => {
    const action = readFileSync(
      path.join(process.cwd(), "src/lib/auth/claim-and-save-board.ts"),
      "utf8",
    );
    expect(action).not.toMatch(/status:\s*503/);
    expect(action).not.toMatch(/Service Unavailable/i);
  });
  it("database call count remains bounded on memory claim path", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_ops" });
    const s = store();
    let ops = 0;
    const wrap = <T extends (...args: never[]) => Promise<unknown>>(fn: T): T =>
      (async (...args: Parameters<T>) => {
        ops += 1;
        return fn(...args);
      }) as T;
    s.findUserByClerkSubject = wrap(s.findUserByClerkSubject.bind(s));
    s.insertUser = wrap(s.insertUser.bind(s));
    s.insertAudit = wrap(s.insertAudit.bind(s));
    s.findClaimByTokenHash = wrap(s.findClaimByTokenHash.bind(s));
    s.insertAthlete = wrap(s.insertAthlete.bind(s));
    s.insertRelationship = wrap(s.insertRelationship.bind(s));
    s.updateRecruitingSessionAthleteId = wrap(
      s.updateRecruitingSessionAthleteId.bind(s),
    );
    s.markClaimClaimed = wrap(s.markClaimClaimed.bind(s));
    useOwnershipStoreForTests(s);
    const sessionId = "12121212-1212-4121-8121-121212121212";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-ops",
    });
    ops = 0;
    await getOrCreateAuthenticatedUser(s);
    await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    expect(ops).toBeLessThanOrEqual(14);
    expect(ops).toBeGreaterThanOrEqual(8);
  });

  it("unavailable dependency surfaces a truthful retry response", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_to" });
    const s = store();
    s.findClaimByTokenHash = async () => {
      throw new Error("database timed out after 6000ms");
    };
    useOwnershipStoreForTests(s);
    const result = await claimAndSaveFootballBoardAction({
      sessionId: "13131313-1313-4131-8131-131313131313",
      claimToken: "z".repeat(24),
      youthPath: false,
      guardianAcknowledged: false,
      unlockAcknowledged: true,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      ageGate: "thirteen_plus",
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/temporarily unavailable|Try again/i);
      expect(result.error).not.toMatch(/timed out after|ECONNRESET|stack/i);
      expect(JSON.stringify(result)).not.toMatch(/sk_|clerk_|postgres/i);
    }
  });

  it("pre-write validation failure performs no ownership mutation", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_pre" });
    const s = store();
    useOwnershipStoreForTests(s);
    await getOrCreateAuthenticatedUser(s);
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken: "short",
        recruitingSessionId: "14141414-1414-4141-8141-141414141414",
      }),
    ).rejects.toBeInstanceOf(ClaimValidationError);
    const rels = await s.listActiveRelationshipsForUser(
      (await s.findUserByClerkSubject("stab_user_pre"))!.id,
    );
    expect(rels).toHaveLength(0);
  });

  it("unique conflict surfaces as claim rejection not unexplained 503", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_conflict" });
    const s = store();
    useOwnershipStoreForTests(s);
    const sessionId = "15151515-1515-4151-8151-151515151515";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-conflict",
    });
    await getOrCreateAuthenticatedUser(s);
    await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    authMock.mockResolvedValue({ userId: "stab_user_conflict_b" });
    await getOrCreateAuthenticatedUser(s);
    const result = await claimAndSaveFootballBoardAction({
      sessionId,
      claimToken,
      youthPath: false,
      guardianAcknowledged: false,
      unlockAcknowledged: true,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      ageGate: "thirteen_plus",
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/already linked|already saved/i);
    }
  });

  it("response payload stays small", async () => {
    authMock.mockResolvedValue({ userId: "stab_user_small" });
    const s = store();
    useOwnershipStoreForTests(s);
    const sessionId = "16161616-1616-4161-8161-161616161616";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-stab-small",
    });
    await getOrCreateAuthenticatedUser(s);
    const result = await claimAndSaveFootballBoardAction({
      sessionId,
      claimToken,
      youthPath: false,
      guardianAcknowledged: false,
      unlockAcknowledged: true,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      ageGate: "thirteen_plus",
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
    });
    expect(result.success).toBe(true);
    expect(JSON.stringify(result).length).toBeLessThan(500);
    expect(JSON.stringify(result)).not.toMatch(/targets|draft|best_25|package/i);
  });
});
