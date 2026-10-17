/**
 * Proves P3 synthetic isolation runs before internal user provisioning.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P3_SOURCE_BRANCH } from "@/lib/deployment/p3-preview-isolation";
import { P3SyntheticWriteAccessDeniedError } from "@/lib/deployment/p3-synthetic-write-guard";
import { createAthleteProfileAction } from "@/app/actions/setup-athlete-actions";
import { claimAndSaveFootballBoardAction } from "@/app/actions/ownership-actions";
import { getOrCreateAuthenticatedUser } from "./internal-user";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { useOwnershipStoreForTests } from "./ownership-store";
import { applyTestConfiguredLegalEnv } from "@/lib/privacy/policy-configuration";
import { resetRateLimitBucketsForTests } from "@/lib/security/rate-limit";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

const APPROVED = [
  "user_2p3Synthetic001",
  "user_2p3Synthetic002",
  "user_2p3Synthetic003",
  "user_2p3Synthetic004",
  "user_2p3Synthetic005",
] as const;

function enableP3Isolation() {
  vi.stubEnv("APP_ENV", "preview");
  vi.stubEnv("P3_ACCEPTANCE_BRANCH", P3_SOURCE_BRANCH);
  vi.stubEnv("AH_P3_SYNTHETIC_WRITE_GUARD", "required");
  vi.stubEnv("P3_ALLOWED_CLERK_SUBJECTS", APPROVED.join(","));
}

describe("P3 synthetic write isolation (provisioning boundary)", () => {
  beforeEach(() => {
    authMock.mockReset();
    resetRateLimitBucketsForTests();
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("signed-out callers never reach provisioning", async () => {
    enableP3Isolation();
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
    authMock.mockResolvedValue({ userId: null });

    const result = await createAthleteProfileAction({
      displayName: "Blocked",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      gradYear: 2027,
      legalAcknowledged: true,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.requiresAuth).toBe(true);
    expect(result.accessDenied).toBeUndefined();
    const store = createMemoryOwnershipStore();
    expect(await store.findUserByClerkSubject(APPROVED[0])).toBeNull();
  });

  it("rejects a sixth subject before insertUser and leaves no internal user row", async () => {
    enableP3Isolation();
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const insertUser = vi.spyOn(store, "insertUser");

    authMock.mockResolvedValue({ userId: "user_2p3Synthetic006" });

    await expect(getOrCreateAuthenticatedUser(store)).rejects.toBeInstanceOf(
      P3SyntheticWriteAccessDeniedError,
    );
    expect(insertUser).not.toHaveBeenCalled();
    expect(await store.findUserByClerkSubject("user_2p3Synthetic006")).toBeNull();
  });

  it("allows an approved subject to provision under configured legal env", async () => {
    enableP3Isolation();
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    authMock.mockResolvedValue({ userId: APPROVED[0] });

    const user = await getOrCreateAuthenticatedUser(store);
    expect(user.clerkSubject).toBe(APPROVED[0]);

    const setup = await createAthleteProfileAction({
      displayName: "Family A Athlete",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      footballPosition: "WR",
      gradYear: 2027,
      state: "TX",
      legalAcknowledged: true,
    });
    expect(setup.success).toBe(true);
  });

  it("denies even approved subjects when the guard flag is missing on P3 preview", async () => {
    enableP3Isolation();
    vi.stubEnv("AH_P3_SYNTHETIC_WRITE_GUARD", "");
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
    authMock.mockResolvedValue({ userId: APPROVED[0] });

    const result = await createAthleteProfileAction({
      displayName: "Blocked by misconfig",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      gradYear: 2027,
      legalAcknowledged: true,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.accessDenied).toBe(true);
  });

  it("returns accessDenied for setup when the subject is not allowlisted", async () => {
    enableP3Isolation();
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
    authMock.mockResolvedValue({ userId: "user_2p3Synthetic006" });

    const result = await createAthleteProfileAction({
      displayName: "Intruder",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      gradYear: 2027,
      legalAcknowledged: true,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.accessDenied).toBe(true);
    expect(result.error).toBe("Access denied.");
  });

  it("ignores forged userId in claim payloads (identity from auth only)", async () => {
    enableP3Isolation();
    authMock.mockResolvedValue({ userId: "user_2p3Synthetic006" });

    const result = await claimAndSaveFootballBoardAction({
      sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
      claimToken: "01234567890123456789012345678901",
      youthPath: false,
      guardianAcknowledged: false,
      unlockAcknowledged: true,
      termsAcknowledged: true,
      privacyNoticeAcknowledged: true,
      ageGate: "thirteen_plus",
      privacyVersion: "privacy-test-v1",
      termsVersion: "terms-test-v1",
      userId: APPROVED[0],
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.accessDenied).toBe(true);
  });

  it("does not apply on production-like env (unchanged behavior)", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("AH_P3_SYNTHETIC_WRITE_GUARD", "required");
    vi.stubEnv("P3_ALLOWED_CLERK_SUBJECTS", APPROVED.join(","));
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    authMock.mockResolvedValue({ userId: "user_2p3Synthetic006" });

    const user = await getOrCreateAuthenticatedUser(store);
    expect(user.clerkSubject).toBe("user_2p3Synthetic006");
  });
});
