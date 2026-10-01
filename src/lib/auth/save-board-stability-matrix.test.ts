/**
 * Save Board stability matrix (in-process, Workers-compatible ownership store).
 * Not a live Cloudflare load test — proves mutation consistency under retries.
 */
/* eslint-disable react-hooks/rules-of-hooks -- useOwnershipStoreForTests is a Vitest store override, not a React Hook */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { useOwnershipStoreForTests } from "./ownership-store";
import {
  claimAnonymousAthleteBoard,
  createAnonymousAthleteClaim,
} from "./anonymous-claims";
import { getOrCreateAuthenticatedUser } from "./internal-user";
import { claimAndSaveFootballBoardAction } from "@/app/actions/ownership-actions";
import { resetRateLimitBucketsForTests } from "@/lib/security/rate-limit";

const authMock = vi.hoisted(() => vi.fn());

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: vi.fn(),
}));

vi.mock("@/lib/recruiting-board/load-session-intake-for-claim", () => ({
  loadSessionIntakeForClaim: vi.fn(async (sessionId: string) => ({
    sessionId,
    athleteNameOptional: "Matrix Athlete",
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
  recordConsentEventMemory: vi.fn(() => ({
    id: "consent-1",
    policyVersion: "privacy-test-v1",
    termsVersion: "terms-test-v1",
    createdAt: new Date().toISOString(),
  })),
}));

describe("Save Board stability matrix", () => {
  beforeEach(() => {
    authMock.mockReset();
    resetRateLimitBucketsForTests();
    useOwnershipStoreForTests(createMemoryOwnershipStore());
    process.env.LEGAL_PRIVACY_VERSION = "privacy-test-v1";
    process.env.LEGAL_TERMS_VERSION = "terms-test-v1";
    process.env.LEGAL_APPROVED_AT = "2026-01-01T00:00:00.000Z";
    process.env.LEGAL_APPROVED_BY = "test";
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
  });

  it("20 sequential unique claims succeed with zero duplicates", async () => {
    let successes = 0;
    for (let i = 0; i < 20; i++) {
      const subject = `matrix_seq_${i}`;
      authMock.mockResolvedValue({ userId: subject });
      const s = createMemoryOwnershipStore();
      useOwnershipStoreForTests(s);
      await getOrCreateAuthenticatedUser(s);
      const sessionId = `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`;
      const { claimToken } = await createAnonymousAthleteClaim(s, {
        recruitingSessionId: sessionId,
        anonymousAthleteKey: `web-athlete-matrix-${i}`,
      });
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
      if (result.success) successes += 1;
      const user = await s.findUserByClerkSubject(subject);
      const rels = await s.listActiveRelationshipsForUser(user!.id);
      expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
        1,
      );
    }
    expect(successes).toBe(20);
  });

  it("10 idempotent replay claims converge on one graph", async () => {
    authMock.mockResolvedValue({ userId: "matrix_replay" });
    const s = createMemoryOwnershipStore();
    useOwnershipStoreForTests(s);
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-matrix-replay",
    });
    let successes = 0;
    for (let i = 0; i < 10; i++) {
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
      if (result.success) successes += 1;
    }
    expect(successes).toBe(10);
    const user = await s.findUserByClerkSubject("matrix_replay");
    const rels = await s.listActiveRelationshipsForUser(user!.id);
    expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
  });

  it("5 legal-incomplete claims are denied without ownership writes", async () => {
    for (let i = 0; i < 5; i++) {
      authMock.mockResolvedValue({ userId: `matrix_legal_${i}` });
      const s = createMemoryOwnershipStore();
      useOwnershipStoreForTests(s);
      await getOrCreateAuthenticatedUser(s);
      const sessionId = `ffffffff-ffff-4fff-8fff-${String(i).padStart(12, "0")}`;
      const { claimToken } = await createAnonymousAthleteClaim(s, {
        recruitingSessionId: sessionId,
        anonymousAthleteKey: `web-athlete-legal-${i}`,
      });
      const result = await claimAndSaveFootballBoardAction({
        sessionId,
        claimToken,
        youthPath: false,
        guardianAcknowledged: false,
        unlockAcknowledged: true,
        termsAcknowledged: false,
        privacyNoticeAcknowledged: true,
        ageGate: "thirteen_plus",
        privacyVersion: "privacy-test-v1",
        termsVersion: "terms-test-v1",
      });
      expect(result.success).toBe(false);
      const user = await s.findUserByClerkSubject(`matrix_legal_${i}`);
      expect(await s.listActiveRelationshipsForUser(user!.id)).toHaveLength(0);
    }
  });

  it("5 unauthorized claims are denied", async () => {
    for (let i = 0; i < 5; i++) {
      authMock.mockResolvedValue({ userId: null });
      const s = createMemoryOwnershipStore();
      useOwnershipStoreForTests(s);
      const result = await claimAndSaveFootballBoardAction({
        sessionId: `aaaaaaaa-aaaa-4aaa-8aaa-${String(100 + i).padStart(12, "0")}`,
        claimToken: "u".repeat(24),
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
        expect(result.requiresAuth).toBe(true);
      }
    }
  });

  it("5 malformed session claims are denied", async () => {
    authMock.mockResolvedValue({ userId: "matrix_malformed" });
    const s = createMemoryOwnershipStore();
    useOwnershipStoreForTests(s);
    await getOrCreateAuthenticatedUser(s);
    for (let i = 0; i < 5; i++) {
      const result = await claimAndSaveFootballBoardAction({
        sessionId: "not-a-uuid",
        claimToken: "m".repeat(24),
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
    }
    const user = await s.findUserByClerkSubject("matrix_malformed");
    expect(await s.listActiveRelationshipsForUser(user!.id)).toHaveLength(0);
  });

  it("3 simulated transaction failures leave no partial ownership", async () => {
    for (let i = 0; i < 3; i++) {
      authMock.mockResolvedValue({ userId: `matrix_tx_${i}` });
      const s = createMemoryOwnershipStore();
      s.consumeOpenClaimWithOwnership = async () => {
        throw new Error("transaction aborted");
      };
      useOwnershipStoreForTests(s);
      await getOrCreateAuthenticatedUser(s);
      const sessionId = `eeeeeeee-eeee-4eee-8eee-${String(i).padStart(12, "0")}`;
      const { claimToken } = await createAnonymousAthleteClaim(s, {
        recruitingSessionId: sessionId,
        anonymousAthleteKey: `web-athlete-tx-${i}`,
      });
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
      const user = await s.findUserByClerkSubject(`matrix_tx_${i}`);
      expect(await s.listActiveRelationshipsForUser(user!.id)).toHaveLength(0);
    }
  });

  it("3 simulated Neon timeouts map to safe unavailable errors", async () => {
    for (let i = 0; i < 3; i++) {
      authMock.mockResolvedValue({ userId: `matrix_to_${i}` });
      const s = createMemoryOwnershipStore();
      s.findClaimByTokenHash = async () => {
        throw new Error("Neon connection timed out after 8000ms");
      };
      useOwnershipStoreForTests(s);
      const result = await claimAndSaveFootballBoardAction({
        sessionId: `cccccccc-cccc-4ccc-8ccc-${String(i).padStart(12, "0")}`,
        claimToken: "t".repeat(24),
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
        expect(result.error).toMatch(/temporarily unavailable/i);
        expect(result.error).not.toMatch(/Neon|timed out after|stack/i);
      }
    }
  });

  it("5 duplicate submissions for completed claims stay owned once", async () => {
    authMock.mockResolvedValue({ userId: "matrix_dup" });
    const s = createMemoryOwnershipStore();
    useOwnershipStoreForTests(s);
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-matrix-dup",
    });
    const first = await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    for (let i = 0; i < 5; i++) {
      const again = await claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
        gradYear: 2027,
      });
      expect(again.alreadyOwned).toBe(true);
      expect(again.athleteId).toBe(first.athleteId);
    }
    const user = await s.findUserByClerkSubject("matrix_dup");
    const rels = await s.listActiveRelationshipsForUser(user!.id);
    expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
  });

  it("5 low-concurrency unique claims remain consistent", async () => {
    const subject = "matrix_conc";
    const s = createMemoryOwnershipStore();
    authMock.mockResolvedValue({ userId: subject });
    useOwnershipStoreForTests(s);
    const user = await getOrCreateAuthenticatedUser(s);
    const claims = await Promise.all(
      Array.from({ length: 5 }, async (_, i) => {
      const sessionId = `cccccccc-cccc-4ccc-8ccc-${String(i).padStart(12, "0")}`;
      const { claimToken } = await createAnonymousAthleteClaim(s, {
        recruitingSessionId: sessionId,
        anonymousAthleteKey: `web-athlete-conc-${i}`,
      });
        return { sessionId, claimToken };
      }),
    );
    const claimed = await Promise.all(
      claims.map(({ sessionId, claimToken }) =>
        claimAnonymousAthleteBoard(s, {
          claimToken,
          recruitingSessionId: sessionId,
          gradYear: 2027,
        }),
      ),
    );
    expect(new Set(claimed.map((row) => row.athleteId))).toHaveLength(5);
    const rels = await s.listActiveRelationshipsForUser(user.id);
    expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
      5,
    );
  });

  it("pre-write failure leaves claim open and no athlete_self", async () => {
    authMock.mockResolvedValue({ userId: "matrix_pre" });
    const s = createMemoryOwnershipStore();
    useOwnershipStoreForTests(s);
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-matrix-pre",
    });
    s.insertAthlete = async () => {
      throw new Error("database timed out after 100ms");
    };
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
        gradYear: 2027,
      }),
    ).rejects.toThrow(/timed out/);
    const { hashClaimToken } = await import("./ownership-memory-store");
    const claim = await s.findClaimByTokenHash(hashClaimToken(claimToken));
    expect(claim?.status).toBe("open");
    const user = await s.findUserByClerkSubject("matrix_pre");
    expect(await s.listActiveRelationshipsForUser(user!.id)).toHaveLength(0);
  });

  it("audit failure leaves the atomic claim open with no ownership", async () => {
    authMock.mockResolvedValue({ userId: "matrix_post" });
    const s = createMemoryOwnershipStore();
    s.consumeOpenClaimWithOwnership = async () => {
      throw new Error("audit write failed");
    };
    useOwnershipStoreForTests(s);
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-matrix-post",
    });
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
        gradYear: 2027,
      }),
    ).rejects.toThrow("audit write failed");
    const { hashClaimToken } = await import("./ownership-memory-store");
    const claim = await s.findClaimByTokenHash(hashClaimToken(claimToken));
    expect(claim?.status).toBe("open");
    const user = await s.findUserByClerkSubject("matrix_post");
    expect(await s.listActiveRelationshipsForUser(user!.id)).toHaveLength(0);
  });
});
