import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAthleteProfileAction } from "@/app/actions/setup-athlete-actions";
import { LEGAL_CONFIGURATION_ERROR_CODE } from "@/lib/privacy/legal-configuration-error";
import { applyTestConfiguredLegalEnv } from "@/lib/privacy/policy-configuration";
import { resetRateLimitBucketsForTests } from "@/lib/security/rate-limit";
import { stubNeutralP3RuntimeEnv } from "@/test/neutral-p3-runtime-env";
import {
  createOwnedAthleteProfile,
  persistCanonicalAthleteSetup,
} from "./create-owned-athlete";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { useOwnershipStoreForTests } from "./ownership-store";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

const validInput = {
  displayName: "Jordan Pilot",
  gradYear: 2027,
  relationshipIntent: "athlete_self" as const,
  classification: "adult" as const,
  primarySport: "football" as const,
  footballPosition: "WR",
  state: "TX",
  legalAcknowledged: true,
  privacyVersion: "privacy-2026-07-14",
  termsVersion: "terms-2026-07-14",
};

describe("authenticated profile persistence", () => {
  beforeEach(() => {
    stubNeutralP3RuntimeEnv();
    authMock.mockReset();
    authMock.mockResolvedValue({ userId: "user_setup_1" });
    resetRateLimitBucketsForTests();
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("records valid consent against the authenticated user, athlete, policy type, version, and timestamp", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const result = await createOwnedAthleteProfile(store, validInput);

    expect(result.activeAthleteId).toBe(result.athleteId);
    expect(result.acceptedPolicies).toHaveLength(2);
    expect(result.acceptedPolicies.map((row) => row.documentType).sort()).toEqual(
      ["privacy", "terms"],
    );
    for (const row of result.acceptedPolicies) {
      expect(row.version).toMatch(/^(privacy|terms)-2026-07-14$/);
      expect(row.acceptedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }

    const persisted = await store.listPolicyAcknowledgementsForUser(result.userId);
    expect(persisted).toHaveLength(2);
    expect(persisted.every((row) => row.userId === result.userId)).toBe(true);
    expect(persisted.every((row) => row.athleteId === result.athleteId)).toBe(true);
  });

  it("returns typed LEGAL_CONFIGURATION_ERROR when production policy configuration is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "");
    vi.stubEnv("LEGAL_TERMS_VERSION", "");
    vi.stubEnv("LEGAL_APPROVED_AT", "");
    vi.stubEnv("LEGAL_APPROVED_BY", "");
    vi.stubEnv("LEGAL_PRIVACY_CONTENT_HASH", "");
    vi.stubEnv("LEGAL_TERMS_CONTENT_HASH", "");

    const result = await createAthleteProfileAction({
      displayName: "Jordan Pilot",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      footballPosition: "WR",
      gradYear: 2027,
      state: "TX",
      legalAcknowledged: true,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.code).toBe(LEGAL_CONFIGURATION_ERROR_CODE);
    expect(result.error.toLowerCase()).not.toMatch(/no athlete|not found/);
    expect(result.error).toMatch(/privacy and terms/i);
  });

  it("is retry-safe: repeated submission updates the same athlete instead of duplicating", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const first = await createOwnedAthleteProfile(store, validInput);
    const second = await createOwnedAthleteProfile(store, {
      ...validInput,
      displayName: "Jordan Updated",
      gradYear: 2028,
    });

    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    expect(second.relationshipId).toBe(first.relationshipId);
    expect(second.activeAthleteId).toBe(first.athleteId);

    const rels = await store.listActiveRelationshipsForUser(first.userId);
    expect(rels.filter((row) => row.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
    const athlete = await store.findAthleteById(first.athleteId);
    expect(athlete?.displayName).toBe("Jordan Updated");
    expect(athlete?.gradYear).toBe(2028);

    const consent = await store.listPolicyAcknowledgementsForUser(first.userId);
    expect(consent).toHaveLength(2);
  });

  it("rolls back athlete ownership when a later transactional step fails", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    store.ensureAthleteProfile = async () => {
      throw new Error("profile_bind_failed");
    };

    await expect(createOwnedAthleteProfile(store, validInput)).rejects.toThrow(
      "profile_bind_failed",
    );

    const user = await store.findUserByClerkSubject("user_setup_1");
    expect(user).toBeNull();
  });

  it("cannot create a second athlete profile when the setup form is resubmitted", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const first = await createOwnedAthleteProfile(store, validInput);
    const second = await createOwnedAthleteProfile(store, validInput);

    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    const rels = await store.listActiveRelationshipsForUser(first.userId);
    expect(rels.filter((row) => row.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
  });

  it("save response includes persisted active athlete context when legal config is ready", async () => {
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const result = await createAthleteProfileAction({
      displayName: "Jordan Pilot",
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      footballPosition: "WR",
      gradYear: 2027,
      state: "TX",
      legalAcknowledged: true,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.activeAthleteId).toBe(result.athleteId);
    expect(result.acceptedPolicies).toHaveLength(2);
    const user = await store.findUserById(result.userId);
    expect(user?.activeAthleteId).toBe(result.athleteId);
  });

  it("creates a guardian relationship for parent or guardian setup", async () => {
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const result = await createAthleteProfileAction({
      intent: "save_profile",
      relationshipIntent: "parent_or_guardian",
      classification: "high_school",
      primarySport: "football",
      gradYear: 2028,
      legalAcknowledged: true,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    const rels = await store.listActiveRelationshipsForUser(result.userId);
    expect(rels[0]?.relationshipType).toBe("guardian");
    const athlete = await store.findAthleteById(result.athleteId);
    expect(athlete?.classification).toBe("high_school");
  });

  it("allows optional position and state to stay empty after save", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const result = await persistCanonicalAthleteSetup(store, {
      ...validInput,
      footballPosition: null,
      state: null,
    });
    const athlete = await store.findAthleteById(result.athleteId);
    expect(athlete?.positionCode).toBeNull();
    expect(athlete?.homeState).toBeNull();
  });

  it("does not rewrite intake fields on a policy-version consent update", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const first = await persistCanonicalAthleteSetup(store, validInput);
    const athleteBefore = await store.findAthleteById(first.athleteId);

    const second = await persistCanonicalAthleteSetup(store, {
      consentUpdateOnly: true,
      legalAcknowledged: true,
      privacyVersion: "privacy-2026-09-01",
      termsVersion: "terms-2026-09-01",
    });

    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    const athleteAfter = await store.findAthleteById(first.athleteId);
    expect(athleteAfter?.displayName).toBe(athleteBefore?.displayName);
    expect(athleteAfter?.gradYear).toBe(athleteBefore?.gradYear);
    expect(athleteAfter?.positionCode).toBe(athleteBefore?.positionCode);
    const consent = await store.listPolicyAcknowledgementsForUser(first.userId);
    expect(
      consent.some(
        (row) =>
          row.documentType === "privacy" && row.version === "privacy-2026-09-01",
      ),
    ).toBe(true);
  });

  it("never creates a second athlete when a returning user saves again", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const first = await persistCanonicalAthleteSetup(store, validInput);
    const second = await persistCanonicalAthleteSetup(store, {
      ...validInput,
      legalAcknowledged: false,
      footballPosition: "QB",
      state: "CA",
    });

    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    const athlete = await store.findAthleteById(first.athleteId);
    expect(athlete?.positionCode).toBe("QB");
    expect(athlete?.homeState).toBe("CA");
    const rels = await store.listActiveRelationshipsForUser(first.userId);
    expect(rels).toHaveLength(1);
  });
});
