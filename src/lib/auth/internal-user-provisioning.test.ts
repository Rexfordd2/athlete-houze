import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { persistCanonicalAthleteSetup } from "./create-owned-athlete";
import { useOwnershipStoreForTests } from "./ownership-store";
import {
  resolveActiveAthleteContext,
  toPublicAthleteContext,
} from "./active-athlete-context";
import {
  AccountDisabledError,
  InternalUserProvisioningError,
  getOrCreateAuthenticatedUser,
  placeholderEmailForSubject,
} from "./internal-user";
import { AuthenticationRequiredError, AuthRuntimeError } from "./identity";
import { applyTestConfiguredLegalEnv } from "@/lib/privacy/policy-configuration";
import type { OwnershipStore } from "./ownership-types";

const authMock = vi.fn();
const currentUserMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => currentUserMock(),
}));

const setupInput = {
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

describe("internal user provisioning", () => {
  beforeEach(() => {
    authMock.mockReset();
    currentUserMock.mockReset();
    authMock.mockResolvedValue({ userId: "user_qa_a" });
    currentUserMock.mockResolvedValue(null);
    useOwnershipStoreForTests(createMemoryOwnershipStore());
    applyTestConfiguredLegalEnv((name, value) => vi.stubEnv(name, value));
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("genuinely signed-out caller is SIGNED_OUT", async () => {
    authMock.mockResolvedValue({ userId: null });
    await expect(
      getOrCreateAuthenticatedUser(createMemoryOwnershipStore()),
    ).rejects.toBeInstanceOf(AuthenticationRequiredError);
    const context = await resolveActiveAthleteContext();
    expect(context.status).toBe("SIGNED_OUT");
    expect(context.reasonCode).toBe("signed_out");
    expect(toPublicAthleteContext(context).athleteId).toBeNull();
  });

  it("auth() runtime failure is SERVER_ERROR, not SIGNED_OUT", async () => {
    authMock.mockRejectedValue(new Error("clerkMiddleware missing"));
    await expect(
      getOrCreateAuthenticatedUser(createMemoryOwnershipStore()),
    ).rejects.toBeInstanceOf(AuthRuntimeError);
    const context = await resolveActiveAthleteContext();
    expect(context.status).toBe("SERVER_ERROR");
    expect(context.reasonCode).toBe("auth_runtime_failed");
    expect(context.status).not.toBe("SIGNED_OUT");
  });

  it("returns a valid existing internal user", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const first = await getOrCreateAuthenticatedUser(store);
    const second = await getOrCreateAuthenticatedUser(store);
    expect(second.id).toBe(first.id);
    expect(second.clerkSubject).toBe("user_qa_a");
  });

  it("creates the first authenticated user", async () => {
    const store = createMemoryOwnershipStore();
    const user = await getOrCreateAuthenticatedUser(store);
    expect(user.clerkSubject).toBe("user_qa_a");
    expect(user.email).toBe(placeholderEmailForSubject("user_qa_a"));
  });

  it("recovers a concurrent unique-subject create race", async () => {
    const store = createMemoryOwnershipStore();
    const [a, b] = await Promise.all([
      getOrCreateAuthenticatedUser(store),
      getOrCreateAuthenticatedUser(store),
    ]);
    expect(a.id).toBe(b.id);
  });

  it("authenticated insert failure is provisioning SERVER_ERROR, not SIGNED_OUT", async () => {
    const store = createMemoryOwnershipStore();
    store.insertUser = async () => {
      const error = new Error("insert_user_failed");
      (error as { code?: string }).code = "57014";
      throw error;
    };
    await expect(getOrCreateAuthenticatedUser(store)).rejects.toBeInstanceOf(
      InternalUserProvisioningError,
    );
    try {
      await getOrCreateAuthenticatedUser(store);
    } catch (error) {
      expect(error).toMatchObject({ stage: "create" });
    }
    useOwnershipStoreForTests(store);
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("SERVER_ERROR");
    expect(context.reasonCode).toBe("user_provisioning_failed");
    expect(context.status).not.toBe("SIGNED_OUT");
  });

  it("placeholder email unique recovers a legacy row and links clerk_subject", async () => {
    const store = createMemoryOwnershipStore();
    const placeholder = placeholderEmailForSubject("user_qa_a");
    const existing = await store.insertUser({
      email: placeholder,
      fullName: "Legacy",
      clerkSubject: null,
    });
    expect(existing.clerkSubject).toBeNull();
    const recovered = await getOrCreateAuthenticatedUser(store);
    expect(recovered.id).toBe(existing.id);
    expect(recovered.clerkSubject).toBe("user_qa_a");
  });

  it("does not attach an authenticated session to a different user's real email", async () => {
    const store = createMemoryOwnershipStore();
    const other = await store.insertUser({
      email: "already-taken@example.com",
      fullName: "Other",
      clerkSubject: "user_other",
    });
    currentUserMock.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "already-taken@example.com" },
      emailAddresses: [{ emailAddress: "already-taken@example.com" }],
      fullName: "QA",
    });
    await expect(getOrCreateAuthenticatedUser(store)).rejects.toBeInstanceOf(
      InternalUserProvisioningError,
    );
    const stillOther = await store.findUserById(other.id);
    expect(stillOther?.clerkSubject).toBe("user_other");
    await expect(store.findUserByClerkSubject("user_qa_a")).resolves.toBeNull();
  });

  it("disabled account stays forbidden", async () => {
    const store = createMemoryOwnershipStore();
    const user = await getOrCreateAuthenticatedUser(store);
    await store.setAccountStatus(user.id, "disabled");
    await expect(getOrCreateAuthenticatedUser(store)).rejects.toBeInstanceOf(
      AccountDisabledError,
    );
    useOwnershipStoreForTests(store);
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("FORBIDDEN");
  });

  it("no athlete link is NO_ATHLETE_LINK, not SIGNED_OUT", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await getOrCreateAuthenticatedUser(store);
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("NO_ATHLETE_LINK");
    expect(context.reasonCode).toBe("no_athlete_link");
    expect(context.status).not.toBe("SIGNED_OUT");
  });

  it("incomplete profile is PROFILE_INCOMPLETE", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, {
      ...setupInput,
      classification: "adult",
    });
    const created = await store.findUserByClerkSubject("user_qa_a");
    expect(created).toBeTruthy();
    const athletes = await store.listActiveRelationshipsForUser(created!.id);
    await store.updateAthlete(athletes[0]!.athleteId, {
      classification: "unknown",
    });
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("PROFILE_INCOMPLETE");
  });

  it("stale consent is CONSENT_UPDATE_REQUIRED", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    await persistCanonicalAthleteSetup(store, setupInput);
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "privacy-2026-09-01");
    vi.stubEnv("LEGAL_TERMS_VERSION", "terms-2026-09-01");
    const context = await resolveActiveAthleteContext({ store });
    expect(context.status).toBe("CONSENT_UPDATE_REQUIRED");
  });

  it("unrelated athlete denial is FORBIDDEN without leaking the id", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const owned = await persistCanonicalAthleteSetup(store, setupInput);
    authMock.mockResolvedValue({ userId: "user_other" });
    await persistCanonicalAthleteSetup(store, {
      ...setupInput,
      displayName: "Other Family",
    });
    const denied = await resolveActiveAthleteContext({
      store,
      requestedAthleteId: owned.athleteId,
    });
    expect(denied.status).toBe("FORBIDDEN");
    expect(denied.reasonCode).toBe("unrelated_athlete");
    expect(toPublicAthleteContext(denied).athleteId).toBeNull();
  });
});

describe("ownership store contract for provisioning", () => {
  it("exposes email lookup and clerk-subject link", async () => {
    const store: OwnershipStore = createMemoryOwnershipStore();
    const row = await store.insertUser({
      email: "clerk-userx@users.internal.athletehouze",
      fullName: "Athlete",
      clerkSubject: "user_x",
    });
    await expect(store.findUserByEmail(row.email)).resolves.toMatchObject({
      id: row.id,
    });
    const relinked = await store.linkClerkSubject(row.id, "user_x");
    expect(relinked.clerkSubject).toBe("user_x");
  });

  it("does not map insert failures to AuthenticationRequiredError in source", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/auth/internal-user.ts"),
      "utf8",
    );
    expect(source).not.toMatch(
      /throw new AuthenticationRequiredError\("Could not resolve authenticated user"\)/,
    );
    expect(source).toContain("InternalUserProvisioningError");
    expect(source).toContain("shouldSkipClerkProfileFetch");
    expect(source).toContain("WebSocketPair");
  });
});
