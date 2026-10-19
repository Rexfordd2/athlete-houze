import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createMemoryOwnershipStore } from "./ownership-memory-store";
import { createOwnedAthleteProfile } from "./create-owned-athlete";
import { useOwnershipStoreForTests } from "./ownership-store";
import { defaultScopeForRelationship } from "./permission-scopes";
import { requireCurrentInternalUser } from "./internal-user";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));

describe("createOwnedAthleteProfile", () => {
  beforeEach(() => {
    authMock.mockReset();
    authMock.mockResolvedValue({ userId: "user_setup_1" });
    useOwnershipStoreForTests(createMemoryOwnershipStore());
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  it("creates athlete_self ownership for adult self-registration", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const result = await createOwnedAthleteProfile(store, {
      displayName: "Jordan Pilot",
      gradYear: 2027,
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      footballPosition: "WR",
      state: "TX",
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    });

    expect(result.alreadyOwned).toBe(false);
    const rels = await store.listActiveRelationshipsForUser(result.userId);
    expect(rels).toHaveLength(1);
    expect(rels[0]?.relationshipType).toBe("athlete_self");
    expect(rels[0]?.athleteId).toBe(result.athleteId);
    const athlete = await store.findAthleteById(result.athleteId);
    expect(athlete?.displayName).toBe("Jordan Pilot");
    expect(athlete?.gradYear).toBe(2027);
    expect(athlete?.classification).toBe("adult");
    expect(athlete?.primarySport).toBe("football");
    expect(athlete?.positionCode).toBe("WR");
    expect(athlete?.homeState).toBe("TX");
  });

  it("is idempotent on duplicate setup submission", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const first = await createOwnedAthleteProfile(store, {
      displayName: "Jordan Pilot",
      gradYear: 2027,
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "soccer",
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    });
    const second = await createOwnedAthleteProfile(store, {
      displayName: "Other Name",
      gradYear: 2028,
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "soccer",
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    });

    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    expect(second.relationshipId).toBe(first.relationshipId);
    const rels = await store.listActiveRelationshipsForUser(first.userId);
    expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
    const athletes = await Promise.all(
      rels.map((r) => store.findAthleteById(r.athleteId)),
    );
    expect(athletes).toHaveLength(1);
  });

  it("creates guardian ownership for parent or guardian setup", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    const result = await createOwnedAthleteProfile(store, {
      displayName: "Parent Name",
      gradYear: 2027,
      relationshipIntent: "parent_or_guardian",
      classification: "high_school",
      primarySport: "basketball",
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    });

    expect(result.alreadyOwned).toBe(false);
    const rels = await store.listActiveRelationshipsForUser(result.userId);
    expect(rels).toHaveLength(1);
    expect(rels[0]?.relationshipType).toBe("guardian");
    expect(rels[0]?.relationshipType).not.toBe("athlete_self");
  });

  it("adds a second guardian-owned athlete without editing the first", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const base = {
      gradYear: 2028,
      relationshipIntent: "parent_or_guardian" as const,
      classification: "high_school" as const,
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    };

    const first = await createOwnedAthleteProfile(store, {
      ...base,
      displayName: "Basketball Child",
      primarySport: "basketball",
      position: "PG",
    });
    const second = await createOwnedAthleteProfile(store, {
      ...base,
      displayName: "Volleyball Child",
      primarySport: "volleyball",
      addAnotherAthlete: true,
    });

    expect(second.alreadyOwned).toBe(false);
    expect(second.athleteId).not.toBe(first.athleteId);
    expect(second.activeAthleteId).toBe(second.athleteId);
    const rels = await store.listActiveRelationshipsForUser(first.userId);
    expect(rels.map((r) => r.relationshipType)).toEqual(["guardian", "guardian"]);
    const firstAthlete = await store.findAthleteById(first.athleteId);
    const secondAthlete = await store.findAthleteById(second.athleteId);
    expect(firstAthlete?.displayName).toBe("Basketball Child");
    expect(firstAthlete?.primarySport).toBe("basketball");
    expect(secondAthlete?.displayName).toBe("Volleyball Child");
    expect(secondAthlete?.primarySport).toBe("volleyball");
  });

  it("refuses add-another-athlete for a self-registered athlete", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const first = await createOwnedAthleteProfile(store, {
      displayName: "Self Athlete",
      gradYear: 2027,
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "soccer",
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    });

    await expect(
      createOwnedAthleteProfile(store, {
        displayName: "Sibling",
        gradYear: 2028,
        relationshipIntent: "parent_or_guardian",
        classification: "high_school",
        primarySport: "tennis",
        legalAcknowledged: true,
        privacyVersion: "privacy-v-test",
        termsVersion: "terms-v-test",
        addAnotherAthlete: true,
      }),
    ).rejects.toThrow(/first athlete profile/i);
    await expect(
      createOwnedAthleteProfile(store, {
        displayName: "Sibling",
        gradYear: 2028,
        relationshipIntent: "athlete_self",
        classification: "adult",
        primarySport: "tennis",
        legalAcknowledged: true,
        privacyVersion: "privacy-v-test",
        termsVersion: "terms-v-test",
        addAnotherAthlete: true,
      }),
    ).rejects.toThrow(/only a parent or guardian/i);
    const rels = await store.listActiveRelationshipsForUser(first.userId);
    expect(rels).toHaveLength(1);
  });

  it("requires a name for an added athlete", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const base = {
      gradYear: 2028,
      relationshipIntent: "parent_or_guardian" as const,
      classification: "high_school" as const,
      primarySport: "volleyball",
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    };
    await createOwnedAthleteProfile(store, { ...base, displayName: "First Child" });
    await expect(
      createOwnedAthleteProfile(store, { ...base, displayName: "  ", addAnotherAthlete: true }),
    ).rejects.toThrow(/athlete's name/i);
  });

  it("lets an invited coach or trainer accept notices without editing the athlete", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);
    const owned = await createOwnedAthleteProfile(store, {
      displayName: "Owned Athlete",
      gradYear: 2027,
      relationshipIntent: "athlete_self",
      classification: "adult",
      primarySport: "football",
      position: "WR",
      legalAcknowledged: true,
      privacyVersion: "privacy-v-test",
      termsVersion: "terms-v-test",
    });
    const before = await store.findAthleteById(owned.athleteId);

    for (const relationshipType of ["coach", "trainer"] as const) {
      const subject = `user_${relationshipType}_1`;
      authMock.mockResolvedValue({ userId: subject });
      const consentOnly = {
        consentUpdateOnly: true,
        legalAcknowledged: true,
        privacyVersion: "privacy-v-test",
        termsVersion: "terms-v-test",
      };
      await expect(createOwnedAthleteProfile(store, consentOnly)).rejects.toThrow(
        /after your athlete profile exists/i,
      );
      const member = await requireCurrentInternalUser(store);
      const link = await store.insertRelationship({
        athleteId: owned.athleteId,
        userId: member.id,
        relationshipType,
        permissionScope: defaultScopeForRelationship(relationshipType),
        status: "active",
        createdByUserId: owned.userId,
      });

      const result = await createOwnedAthleteProfile(store, consentOnly);

      expect(result).toMatchObject({
        athleteId: owned.athleteId,
        relationshipId: link.id,
        userId: member.id,
        alreadyOwned: false,
      });
      const acks = await store.listPolicyAcknowledgementsForUser(member.id);
      expect(acks.map((row) => [row.documentType, row.version]).sort()).toEqual([
        ["privacy", "privacy-v-test"],
        ["terms", "terms-v-test"],
      ]);
      const rels = await store.listActiveRelationshipsForUser(member.id);
      expect(rels.map((r) => r.relationshipType)).toEqual([relationshipType]);
      await expect(
        createOwnedAthleteProfile(store, { ...consentOnly, privacyVersion: "placeholder" }),
      ).rejects.toThrow(/placeholder/i);
    }

    expect(await store.findAthleteById(owned.athleteId)).toEqual(before);
  });

  it("rejects high-school self-registration without guardian acknowledgment", async () => {
    const store = createMemoryOwnershipStore();
    useOwnershipStoreForTests(store);

    await expect(
      createOwnedAthleteProfile(store, {
        displayName: "Young Athlete",
        gradYear: 2028,
        relationshipIntent: "athlete_self",
        classification: "high_school",
        primarySport: "soccer",
        legalAcknowledged: true,
        privacyVersion: "privacy-v-test",
        termsVersion: "terms-v-test",
      }),
    ).rejects.toThrow(/parent\/guardian path/i);

    const users = await store.findUserByClerkSubject("user_setup_1");
    if (users) {
      const rels = await store.listActiveRelationshipsForUser(users.id);
      expect(rels).toHaveLength(0);
    }
  });
});

describe("auth onboarding surface contracts", () => {
  it("SignIn and SignUp panels default to setup, not auth-check", () => {
    const signIn = readFileSync(
      path.join(process.cwd(), "src/components/auth/SignInPanel.tsx"),
      "utf8",
    );
    const signUp = readFileSync(
      path.join(process.cwd(), "src/components/auth/SignUpPanel.tsx"),
      "utf8",
    );
    expect(signIn).toContain("DEFAULT_POST_AUTH_PATH");
    expect(signUp).toContain("DEFAULT_POST_AUTH_PATH");
    expect(signIn).not.toContain('fallbackRedirectUrl="/dashboard/auth-check"');
    expect(signUp).not.toContain('fallbackRedirectUrl="/dashboard/auth-check"');
    expect(signIn).toContain('signUpUrl="/sign-up"');
    expect(signUp).toContain('signInUrl="/sign-in"');
  });

  it("sign-in page shows Create account; sign-up shows Sign in", () => {
    const signInPage = readFileSync(
      path.join(process.cwd(), "src/app/sign-in/[[...sign-in]]/page.tsx"),
      "utf8",
    );
    const signUpPage = readFileSync(
      path.join(process.cwd(), "src/app/sign-up/[[...sign-up]]/page.tsx"),
      "utf8",
    );
    expect(signInPage).toContain("Create account");
    expect(signInPage).toContain('href="/sign-up"');
    expect(signUpPage).toContain("Sign in");
    expect(signUpPage).toContain('href="/sign-in"');
    expect(signUpPage).toContain("Create account");
  });

  it("ProductChrome and Save Board expose Create account", () => {
    const chrome = readFileSync(
      path.join(process.cwd(), "src/components/athlete-houze/ProductChrome.tsx"),
      "utf8",
    );
    const saveBoard = readFileSync(
      path.join(process.cwd(), "src/components/football/FootballSaveBoardPanel.tsx"),
      "utf8",
    );
    expect(chrome).toContain("AuthEntryLinks");
    expect(saveBoard).toContain("Create account to save your board");
    expect(saveBoard).toContain("Already have an account?");
  });

  it("setup page is participant onboarding, not auth-check", () => {
    const setup = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/setup/page.tsx"),
      "utf8",
    );
    expect(setup).toContain("CanonicalSetupForm");
    expect(setup).not.toContain("Auth status");
    expect(setup).toContain("Welcome to Athlete Houze");
  });

  it("home does not render operator tools; operator pages stay gated", () => {
    const dashboard = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    expect(dashboard).not.toContain("isOperatorUiEnabled");
    expect(dashboard).not.toContain("showOperatorTools");
    const demo = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/demo/page.tsx"),
      "utf8",
    );
    expect(demo).toContain("requireOperatorUiPage");
  });
});
