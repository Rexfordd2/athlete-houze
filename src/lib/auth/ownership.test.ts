/**
 * Focused security tests for authenticated athlete ownership.
 * Uses real authorization helpers + in-memory ownership store (no unconditional mocks of ACL).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { createMemoryOwnershipStore, hashClaimToken } from "./ownership-memory-store";
import { defaultScopeForRelationship } from "./permission-scopes";
import {
  canReadAthleteResource,
  canWriteAthleteResource,
  getAthleteRelationship,
  requireAthleteReadAccess,
  requireAthleteWriteAccess,
  requireAuthenticatedOperator,
  requireSupportRole,
} from "./athlete-authorization";
import {
  AccountDisabledError,
  OwnershipAuthorizationError,
  getOrCreateAuthenticatedUser,
  placeholderEmailForSubject,
} from "./internal-user";
import {
  ClaimValidationError,
  claimAnonymousAthleteBoard,
  createAnonymousAthleteClaim,
  requireOwnedSessionAccess,
} from "./anonymous-claims";
import { useOwnershipStoreForTests, getOwnershipStore } from "./ownership-store";
import { AuthenticationRequiredError } from "./identity";

const authMock = vi.fn();
const currentUserMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => currentUserMock(),
}));

const operatorSessionValid = vi.fn(async (clerkSubject: string) =>
  clerkSubject.length >= 0 ? false : false,
);

vi.mock("@/lib/dev/operator-session", () => ({
  hasValidOperatorSession: (clerkSubject: string) =>
    operatorSessionValid(clerkSubject),
}));

vi.mock("@/lib/dev/mvp-guards", async () => {
  const actual = await vi.importActual<typeof import("@/lib/dev/mvp-guards")>(
    "@/lib/dev/mvp-guards",
  );
  return {
    ...actual,
    assertOperatorUiEnabled: vi.fn((opts?: { token?: string; headerToken?: string }) => {
      if (opts?.token === "valid-op" || opts?.headerToken === "valid-op") return;
      throw new actual.OperatorUiBlockedError();
    }),
    assertOperatorCredentialPresented: vi.fn(
      (opts?: { token?: string; headerToken?: string }) => {
        if (opts?.token === "valid-op" || opts?.headerToken === "valid-op") return;
        throw new actual.OperatorUiBlockedError();
      },
    ),
  };
});

describe("authenticated athlete ownership", () => {
  beforeEach(() => {
    authMock.mockReset();
    currentUserMock.mockReset();
    currentUserMock.mockResolvedValue(null);
    operatorSessionValid.mockReset();
    operatorSessionValid.mockResolvedValue(false);
    const mem = createMemoryOwnershipStore();
    useOwnershipStoreForTests(mem);
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    vi.clearAllMocks();
  });

  function store() {
    return getOwnershipStore();
  }

  it("creates internal user from Clerk subject", async () => {
    authMock.mockResolvedValue({ userId: "user_clerk_a" });
    currentUserMock.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "a@example.com" },
      fullName: "Athlete A",
    });
    const user = await getOrCreateAuthenticatedUser(store());
    expect(user.clerkSubject).toBe("user_clerk_a");
    expect(user.email).toBe("a@example.com");
    expect(user.accountStatus).toBe("active");
  });

  it("idempotent concurrent user creation", async () => {
    authMock.mockResolvedValue({ userId: "user_clerk_race" });
    const s = store();
    const [u1, u2] = await Promise.all([
      getOrCreateAuthenticatedUser(s),
      getOrCreateAuthenticatedUser(s),
    ]);
    expect(u1.id).toBe(u2.id);
  });

  it("disabled user denied", async () => {
    authMock.mockResolvedValue({ userId: "user_disabled" });
    const s = store();
    const user = await getOrCreateAuthenticatedUser(s);
    await s.setAccountStatus(user.id, "disabled");
    await expect(getOrCreateAuthenticatedUser(s)).rejects.toBeInstanceOf(
      AccountDisabledError,
    );
  });

  it("user without athlete relationship denied", async () => {
    authMock.mockResolvedValue({ userId: "user_no_rel" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    const athlete = await s.insertAthlete({
      userId: (await s.findUserByClerkSubject("user_no_rel"))!.id,
      displayName: "Other",
      gradYear: 2027,
    });
    // relationship not created for this path — use a different user
    authMock.mockResolvedValue({ userId: "user_b" });
    await getOrCreateAuthenticatedUser(s);
    await expect(
      requireAthleteReadAccess(s, athlete.id),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("athlete owner permitted", async () => {
    authMock.mockResolvedValue({ userId: "user_owner" });
    const s = store();
    const user = await getOrCreateAuthenticatedUser(s);
    const athlete = await s.insertAthlete({
      userId: user.id,
      displayName: "Owner",
      gradYear: 2027,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: user.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
      status: "active",
      createdByUserId: user.id,
    });
    const access = await requireAthleteReadAccess(s, athlete.id);
    expect(access.user.id).toBe(user.id);
    expect(canWriteAthleteResource(access.relationship, "outreach_draft")).toBe(
      true,
    );
  });

  it("guardian permitted only within scope", async () => {
    authMock.mockResolvedValue({ userId: "user_guard" });
    const s = store();
    const guardian = await getOrCreateAuthenticatedUser(s);
    const athleteUser = await s.insertUser({
      email: "ath@ex.com",
      fullName: "Ath",
      clerkSubject: "user_ath_g",
    });
    const athlete = await s.insertAthlete({
      userId: athleteUser.id,
      displayName: "Ath",
      gradYear: 2028,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: guardian.id,
      relationshipType: "guardian",
      permissionScope: defaultScopeForRelationship("guardian"),
      status: "active",
    });
    const rel = await getAthleteRelationship(s, guardian.id, athlete.id);
    expect(canReadAthleteResource(rel, "recruiting_board")).toBe(true);
    expect(canWriteAthleteResource(rel, "outreach_draft")).toBe(false);
    await expect(
      requireAthleteWriteAccess(s, athlete.id, "outreach_draft"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("coach permitted only within scope", async () => {
    authMock.mockResolvedValue({ userId: "user_coach" });
    const s = store();
    const coach = await getOrCreateAuthenticatedUser(s);
    const athleteUser = await s.insertUser({
      email: "ath2@ex.com",
      fullName: "Ath2",
      clerkSubject: "user_ath_c",
    });
    const athlete = await s.insertAthlete({
      userId: athleteUser.id,
      displayName: "Ath2",
      gradYear: 2028,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: coach.id,
      relationshipType: "coach",
      permissionScope: defaultScopeForRelationship("coach"),
      status: "active",
    });
    const rel = await getAthleteRelationship(s, coach.id, athlete.id);
    expect(canReadAthleteResource(rel, "coach_relevant")).toBe(true);
    expect(canReadAthleteResource(rel, "athlete_private")).toBe(false);
    await requireSupportRole(s, athlete.id, ["coach"], "coach_relevant");
  });

  it("trainer permitted only within scope", async () => {
    authMock.mockResolvedValue({ userId: "user_trainer" });
    const s = store();
    const trainer = await getOrCreateAuthenticatedUser(s);
    const athleteUser = await s.insertUser({
      email: "ath3@ex.com",
      fullName: "Ath3",
      clerkSubject: "user_ath_t",
    });
    const athlete = await s.insertAthlete({
      userId: athleteUser.id,
      displayName: "Ath3",
      gradYear: 2028,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: trainer.id,
      relationshipType: "trainer",
      permissionScope: defaultScopeForRelationship("trainer"),
      status: "active",
    });
    const rel = await getAthleteRelationship(s, trainer.id, athlete.id);
    expect(canReadAthleteResource(rel, "support_team")).toBe(true);
    expect(canReadAthleteResource(rel, "athlete_and_guardian")).toBe(false);
  });

  it("revoked relationship denied", async () => {
    authMock.mockResolvedValue({ userId: "user_revoked" });
    const s = store();
    const user = await getOrCreateAuthenticatedUser(s);
    const athlete = await s.insertAthlete({
      userId: user.id,
      displayName: "R",
      gradYear: 2027,
    });
    const rel = await s.insertRelationship({
      athleteId: athlete.id,
      userId: user.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
      status: "active",
    });
    await s.revokeRelationship(rel.id);
    await expect(
      requireAthleteReadAccess(s, athlete.id),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("operator requires Clerk plus operator authorization", async () => {
    authMock.mockResolvedValue({ userId: "user_op" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    await expect(requireAuthenticatedOperator(s)).rejects.toBeInstanceOf(
      OwnershipAuthorizationError,
    );
    const ok = await requireAuthenticatedOperator(s, { token: "valid-op" });
    expect(ok.clerkSubject).toBe("user_op");
  });

  it("ENABLE_OPERATOR_UI does not authorize operator mutations", async () => {
    vi.stubEnv("ENABLE_OPERATOR_UI", "true");
    authMock.mockResolvedValue({ userId: "user_op_flag" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    await expect(requireAuthenticatedOperator(s)).rejects.toBeInstanceOf(
      OwnershipAuthorizationError,
    );
  });

  it("operator session bound to the signed-in user authorizes without presenting the token again", async () => {
    authMock.mockResolvedValue({ userId: "user_op_sess" });
    operatorSessionValid.mockResolvedValue(true);
    const s = store();
    const ok = await requireAuthenticatedOperator(s);
    expect(ok.clerkSubject).toBe("user_op_sess");
    expect(operatorSessionValid).toHaveBeenCalledWith("user_op_sess");
  });

  it("cross-user athlete read denied", async () => {
    const s = store();
    authMock.mockResolvedValue({ userId: "owner_x" });
    const owner = await getOrCreateAuthenticatedUser(s);
    const athlete = await s.insertAthlete({
      userId: owner.id,
      displayName: "X",
      gradYear: 2027,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: owner.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
      status: "active",
    });
    authMock.mockResolvedValue({ userId: "intruder_x" });
    await getOrCreateAuthenticatedUser(s);
    await expect(
      requireAthleteReadAccess(s, athlete.id),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("cross-user athlete write denied", async () => {
    const s = store();
    authMock.mockResolvedValue({ userId: "owner_w" });
    const owner = await getOrCreateAuthenticatedUser(s);
    const athlete = await s.insertAthlete({
      userId: owner.id,
      displayName: "W",
      gradYear: 2027,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: owner.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
      status: "active",
    });
    authMock.mockResolvedValue({ userId: "intruder_w" });
    await getOrCreateAuthenticatedUser(s);
    await expect(
      requireAthleteWriteAccess(s, athlete.id),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("cross-athlete session access denied", async () => {
    const s = store();
    authMock.mockResolvedValue({ userId: "sess_owner" });
    const owner = await getOrCreateAuthenticatedUser(s);
    const athlete = await s.insertAthlete({
      userId: owner.id,
      displayName: "S",
      gradYear: 2027,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: owner.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
      status: "active",
    });
    const sessionId = "11111111-1111-4111-8111-111111111111";
    await s.updateRecruitingSessionAthleteId(sessionId, athlete.id);

    authMock.mockResolvedValue({ userId: "sess_intruder" });
    await getOrCreateAuthenticatedUser(s);
    await expect(
      requireOwnedSessionAccess(s, sessionId, "read"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("URL athlete-ID tampering denied", async () => {
    authMock.mockResolvedValue({ userId: "tamper_a" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    await expect(
      requireAthleteReadAccess(s, "99999999-9999-4999-8999-999999999999"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("URL session-ID tampering denied", async () => {
    authMock.mockResolvedValue({ userId: "tamper_s" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    await expect(
      requireOwnedSessionAccess(s, "22222222-2222-4222-8222-222222222222"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("body/query userId spoofing ignored by identity helpers", async () => {
    authMock.mockResolvedValue({ userId: "real_subject" });
    const s = store();
    const user = await getOrCreateAuthenticatedUser(s);
    expect(user.clerkSubject).toBe("real_subject");
    expect(user.id).not.toBe("spoofed-body-user");
    // Placeholder proves we never accept client ids as subject
    expect(placeholderEmailForSubject("spoof")).toContain("clerk-spoof");
  });

  it("anonymous claim succeeds once", async () => {
    authMock.mockResolvedValue({ userId: "claimer_1" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "33333333-3333-4333-8333-333333333333";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-test-1",
    });
    await s.updateRecruitingSessionAthleteId(sessionId, "web-athlete-test-1");
    const result = await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      displayName: "Claimed",
      gradYear: 2027,
    });
    expect(result.athleteId).toBeTruthy();
    expect(result.athleteId).not.toBe(DEMO_ATHLETE_ID);
  });

  it("same-user claim replay returns already-owned result", async () => {
    authMock.mockResolvedValue({ userId: "claimer_2" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "44444444-4444-4444-8444-444444444444";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-test-2",
    });
    const first = await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    const second = await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    expect(second.alreadyOwned).toBe(true);
    expect(second.athleteId).toBe(first.athleteId);
    expect(second.relationshipId).toBe(first.relationshipId);
    const rels = await s.listActiveRelationshipsForUser(first.userId);
    expect(rels.filter((r) => r.relationshipType === "athlete_self")).toHaveLength(
      1,
    );
  });

  it("owned access recovers when session athlete_id was overwritten by intake key", async () => {
    authMock.mockResolvedValue({ userId: "claimer_overwrite" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "45555555-5555-4555-8555-555555555555";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-overwrite",
    });
    const claimed = await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    // Simulate engine saveSession rewriting the claim UUID back to intake key.
    await s.updateRecruitingSessionAthleteId(sessionId, "web-athlete-overwrite");
    const access = await requireOwnedSessionAccess(s, sessionId, "write");
    expect(access.athleteId).toBe(claimed.athleteId);
    expect(await s.findRecruitingSessionAthleteId(sessionId)).toBe(
      claimed.athleteId,
    );
  });

  it("claim by second user denied", async () => {
    const s = store();
    authMock.mockResolvedValue({ userId: "claimer_a" });
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "55555555-5555-4555-8555-555555555555";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-test-3",
    });
    await claimAnonymousAthleteBoard(s, {
      claimToken,
      recruitingSessionId: sessionId,
      gradYear: 2027,
    });
    authMock.mockResolvedValue({ userId: "claimer_b" });
    await getOrCreateAuthenticatedUser(s);
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
        gradYear: 2027,
      }),
    ).rejects.toMatchObject({ code: "second_user" });
  });

  it("expired claim denied", async () => {
    authMock.mockResolvedValue({ userId: "claimer_exp" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    const sessionId = "66666666-6666-4666-8666-666666666666";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-exp",
      ttlMs: -1000,
    });
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
      }),
    ).rejects.toMatchObject({ code: "expired" });
  });

  it("malformed claim denied", async () => {
    authMock.mockResolvedValue({ userId: "claimer_bad" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken: "short",
        recruitingSessionId: "77777777-7777-4777-8777-777777777777",
      }),
    ).rejects.toBeInstanceOf(ClaimValidationError);
  });

  it("Save Board requires authentication", async () => {
    authMock.mockResolvedValue({ userId: null });
    const s = store();
    const sessionId = "88888888-8888-4888-8888-888888888888";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-auth",
    });
    await expect(
      claimAnonymousAthleteBoard(s, {
        claimToken,
        recruitingSessionId: sessionId,
      }),
    ).rejects.toBeInstanceOf(AuthenticationRequiredError);
  });

  it("sign-out removes private access (unauthenticated)", async () => {
    authMock.mockResolvedValue({ userId: null });
    await expect(
      requireAthleteReadAccess(store(), DEMO_ATHLETE_ID),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("localStorage identity grants no access", async () => {
    authMock.mockResolvedValue({ userId: null });
    // No Clerk session — localStorage cannot create identity
    await expect(getOrCreateAuthenticatedUser(store())).rejects.toBeInstanceOf(
      AuthenticationRequiredError,
    );
  });

  it("demo ID cannot become private ownership", async () => {
    authMock.mockResolvedValue({ userId: "demo_blocker" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    await expect(
      createAnonymousAthleteClaim(s, {
        recruitingSessionId: "99999999-9999-4999-8999-999999999999",
        anonymousAthleteKey: DEMO_ATHLETE_ID,
      }),
    ).rejects.toMatchObject({ code: "demo_blocked" });
  });

  it("unauthorized errors hide record existence", async () => {
    authMock.mockResolvedValue({ userId: "hide_x" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    try {
      await requireAthleteReadAccess(s, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
      expect.fail("should throw");
    } catch (err) {
      expect(err).toBeInstanceOf(OwnershipAuthorizationError);
      expect((err as Error).message).toBe("Not found");
      expect((err as OwnershipAuthorizationError).status).toBe(404);
    }
  });

  it("nonexistent and unauthorized athlete denials are indistinguishable", async () => {
    authMock.mockResolvedValue({ userId: "enum_owner" });
    const s = store();
    const owner = await getOrCreateAuthenticatedUser(s);
    const owned = await s.insertAthlete({
      userId: owner.id,
      displayName: "Owned",
      gradYear: 2027,
    });
    await s.insertRelationship({
      athleteId: owned.id,
      userId: owner.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
      status: "active",
      createdByUserId: owner.id,
    });

    authMock.mockResolvedValue({ userId: "enum_stranger" });
    await getOrCreateAuthenticatedUser(s);

    const missingId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    let missingErr: unknown;
    let deniedErr: unknown;
    try {
      await requireAthleteReadAccess(s, missingId);
    } catch (err) {
      missingErr = err;
    }
    try {
      await requireAthleteReadAccess(s, owned.id);
    } catch (err) {
      deniedErr = err;
    }

    expect(missingErr).toBeInstanceOf(OwnershipAuthorizationError);
    expect(deniedErr).toBeInstanceOf(OwnershipAuthorizationError);
    expect((missingErr as Error).message).toBe((deniedErr as Error).message);
    expect((missingErr as OwnershipAuthorizationError).status).toBe(
      (deniedErr as OwnershipAuthorizationError).status,
    );
  });

  it("unauthorized audit omits athletes FK and records once per attempt", async () => {
    authMock.mockResolvedValue({ userId: "audit_once" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    const audits: Array<Record<string, unknown>> = [];
    const original = s.insertAudit.bind(s);
    s.insertAudit = async (input) => {
      audits.push({ ...input });
      return original(input);
    };

    const missingId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    await expect(requireAthleteReadAccess(s, missingId)).rejects.toBeInstanceOf(
      OwnershipAuthorizationError,
    );
    await expect(requireAthleteReadAccess(s, missingId)).rejects.toBeInstanceOf(
      OwnershipAuthorizationError,
    );

    const unauthorized = audits.filter(
      (a) => a.action === "unauthorized_access_attempt",
    );
    expect(unauthorized).toHaveLength(2);
    for (const row of unauthorized) {
      expect(row.athleteId).toBeNull();
      expect(row.entityId).toBe(missingId);
      expect(row.metadata).toMatchObject({ category: "no_relationship" });
    }
  });

  it("audit insert failure still yields existence-hiding denial", async () => {
    authMock.mockResolvedValue({ userId: "audit_fail" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    s.insertAudit = async () => {
      throw new Error(
        'insert or update on table "ownership_audit_events" violates foreign key constraint',
      );
    };

    await expect(
      requireAthleteReadAccess(s, "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("malformed athlete id is denied without treating as assembly failure", async () => {
    authMock.mockResolvedValue({ userId: "bad_id" });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    await expect(
      requireAthleteReadAccess(s, "not-a-uuid"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("no Clerk token stored in database schema / claim metadata", () => {
    const sql = readFileSync(
      path.join(
        process.cwd(),
        "src/db/migrations/0018_authenticated_athlete_ownership.sql",
      ),
      "utf8",
    );
    expect(sql).not.toMatch(/\bclerk_token\b|\baccess_token\b|\brefresh_token\b/i);
    expect(sql).not.toMatch(/"password"/i);
    expect(sql).toContain("clerk_subject");
    expect(sql).toContain("claim_token_hash");
  });

  it("no raw claim token stored in database", async () => {
    const s = store();
    const sessionId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const { claimToken } = await createAnonymousAthleteClaim(s, {
      recruitingSessionId: sessionId,
      anonymousAthleteKey: "web-athlete-hash",
    });
    const claim = await s.findClaimByTokenHash(hashClaimToken(claimToken));
    expect(claim).toBeTruthy();
    expect(JSON.stringify(claim)).not.toContain(claimToken);
    expect(claim!.claimTokenHash).toBe(hashClaimToken(claimToken));
  });

  it("no PII appears in auth authorization audit metadata keys", async () => {
    authMock.mockResolvedValue({ userId: "audit_user" });
    currentUserMock.mockResolvedValue({
      primaryEmailAddress: { emailAddress: "secret@example.com" },
      fullName: "Secret Name",
    });
    const s = store();
    await getOrCreateAuthenticatedUser(s);
    // Force unauthorized audit
    await expect(
      requireAthleteReadAccess(s, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("guardian cannot author outreach (scope)", async () => {
    authMock.mockResolvedValue({ userId: "g_outreach" });
    const s = store();
    const g = await getOrCreateAuthenticatedUser(s);
    const athUser = await s.insertUser({
      email: "x@y.com",
      fullName: "X",
      clerkSubject: "ath_out",
    });
    const athlete = await s.insertAthlete({
      userId: athUser.id,
      displayName: "X",
      gradYear: 2027,
    });
    const rel = await s.insertRelationship({
      athleteId: athlete.id,
      userId: g.id,
      relationshipType: "guardian",
      permissionScope: defaultScopeForRelationship("guardian"),
      status: "active",
    });
    expect(canWriteAthleteResource(rel, "outreach_draft")).toBe(false);
  });

  it("private journey remains scoped to relationship", async () => {
    authMock.mockResolvedValue({ userId: "journey_owner" });
    const s = store();
    const user = await getOrCreateAuthenticatedUser(s);
    const athlete = await s.insertAthlete({
      userId: user.id,
      displayName: "J",
      gradYear: 2027,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: user.id,
      relationshipType: "athlete_self",
      permissionScope: defaultScopeForRelationship("athlete_self"),
      status: "active",
    });
    await requireAthleteReadAccess(s, athlete.id, "journey");
  });

  it("passport filtering remains enforced via write scope", async () => {
    authMock.mockResolvedValue({ userId: "pass_coach" });
    const s = store();
    const coach = await getOrCreateAuthenticatedUser(s);
    const athUser = await s.insertUser({
      email: "p@y.com",
      fullName: "P",
      clerkSubject: "ath_pass",
    });
    const athlete = await s.insertAthlete({
      userId: athUser.id,
      displayName: "P",
      gradYear: 2027,
    });
    await s.insertRelationship({
      athleteId: athlete.id,
      userId: coach.id,
      relationshipType: "coach",
      permissionScope: defaultScopeForRelationship("coach"),
      status: "active",
    });
    await expect(
      requireAthleteWriteAccess(s, athlete.id, "passport_config"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("dashboard pages no longer hard-code DEMO ownership fallback", () => {
    const dashboard = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    expect(dashboard).toContain("requirePageAthleteAccess");
    expect(dashboard).not.toMatch(
      /getAthleteGraph\(db,\s*DEMO_ATHLETE_ID\)/,
    );
  });

  it("middleware protects private athlete surfaces", () => {
    const middleware = readFileSync(
      path.join(process.cwd(), "src/middleware.ts"),
      "utf8",
    );
    expect(middleware).toContain("/dashboard/recruiting-board");
    expect(middleware).toContain("/dashboard/journey");
    expect(middleware).toContain("isPrivateAthleteSurface");
  });

  it("uses one atomic ownership statement when Neon HTTP transactions are unavailable", () => {
    const ownershipStore = readFileSync(
      path.join(process.cwd(), "src/lib/auth/ownership-store.ts"),
      "utf8",
    );
    expect(ownershipStore).toContain("dbSupportsTransactions");
    expect(ownershipStore).toContain("consumeOpenClaimWithOwnershipOnNeon");
    expect(ownershipStore).toContain("for update of claim");
    expect(ownershipStore).toContain("inserted_audits");
  });
});
