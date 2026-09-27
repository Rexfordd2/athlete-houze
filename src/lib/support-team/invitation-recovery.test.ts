import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryOwnershipStore } from "@/lib/auth/ownership-memory-store";
import type { OwnershipStore } from "@/lib/auth/ownership-types";
import { defaultScopeForRelationship } from "@/lib/auth/permission-scopes";
import {
  InvitationAcceptanceInterrupted,
  acceptSupportInvitation,
  isResumableClaimant,
  previewSupportInvitation,
  reopenCompletedSupportInvitation,
  selectAthleteForAcceptedInvitation,
  selectInvitedAthlete,
} from "./invitations";

const resolveInvitationByTokenHash = vi.fn();
const claimInvitationForUser = vi.fn();
const activateStakeholderLink = vi.fn();
const findStakeholderLinkForAthlete = vi.fn();
const findActiveStakeholderLinkForUser = vi.fn();
const releaseClaimedInvitation = vi.fn();
const insertSupportAuditEvent = vi.fn();
const findAthleteDisplayName = vi.fn();
const revokeStakeholderLinkRecord = vi.fn();
const supersedePendingInvitationsForRole = vi.fn();
const revokeOrphanInvitedLinksForRole = vi.fn();

vi.mock("./repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./repository")>();
  return {
    ...actual,
    resolveInvitationByTokenHash: (...args: unknown[]) =>
      resolveInvitationByTokenHash(...args),
    claimInvitationForUser: (...args: unknown[]) => claimInvitationForUser(...args),
    activateStakeholderLink: (...args: unknown[]) => activateStakeholderLink(...args),
    findStakeholderLinkForAthlete: (...args: unknown[]) =>
      findStakeholderLinkForAthlete(...args),
    findActiveStakeholderLinkForUser: (...args: unknown[]) =>
      findActiveStakeholderLinkForUser(...args),
    releaseClaimedInvitation: (...args: unknown[]) =>
      releaseClaimedInvitation(...args),
    insertSupportAuditEvent: (...args: unknown[]) => insertSupportAuditEvent(...args),
    findAthleteDisplayName: (...args: unknown[]) => findAthleteDisplayName(...args),
    revokeStakeholderLinkRecord: (...args: unknown[]) =>
      revokeStakeholderLinkRecord(...args),
    supersedePendingInvitationsForRole: (...args: unknown[]) =>
      supersedePendingInvitationsForRole(...args),
    revokeOrphanInvitedLinksForRole: (...args: unknown[]) =>
      revokeOrphanInvitedLinksForRole(...args),
  };
});

const NOW = new Date("2026-03-01T00:00:00.000Z");
const ATHLETE_ID = "11111111-1111-4111-8111-111111111111";
const USER_A = "22222222-2222-4222-8222-222222222222";
const USER_B = "33333333-3333-4333-8333-333333333333";

function invitation(overrides: Record<string, unknown> = {}) {
  return {
    id: "invite-1",
    athleteId: ATHLETE_ID,
    stakeholderLinkId: "link-1",
    role: "guardian",
    acceptedUserId: null,
    createdByUserId: "owner-1",
    expiresAt: new Date("2026-04-01T00:00:00.000Z"),
    status: "pending",
    ...overrides,
  };
}

function link(overrides: Record<string, unknown> = {}) {
  return {
    id: "link-1",
    athleteId: ATHLETE_ID,
    userId: null,
    status: "invited",
    role: "guardian",
    ...overrides,
  };
}

describe("invitation preview recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("treats only the claiming user as resumable", () => {
    expect(isResumableClaimant(USER_A, USER_A)).toBe(true);
    expect(isResumableClaimant(USER_B, USER_A)).toBe(false);
    expect(isResumableClaimant(null, USER_A)).toBe(false);
    expect(isResumableClaimant(USER_A, null)).toBe(false);
  });

  it("shows recovery to the claimant when access is unfinished, and already_used to everyone else", async () => {
    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "already_accepted",
      invitation: invitation({
        status: "accepted",
        acceptedUserId: USER_A,
      }),
    });
    findAthleteDisplayName.mockResolvedValue("Preview Athlete Reed");
    findStakeholderLinkForAthlete.mockResolvedValue(null);
    findActiveStakeholderLinkForUser.mockResolvedValue(null);

    const forClaimant = await previewSupportInvitation({} as never, "token", {
      now: NOW,
      viewerUserId: USER_A,
      store: createMemoryOwnershipStore(),
    });
    expect(forClaimant).toMatchObject({
      status: "recovery_required",
      athleteDisplayName: "Preview Athlete Reed",
      roleLabel: "Parent / guardian",
    });

    const forOther = await previewSupportInvitation({} as never, "token", {
      now: NOW,
      viewerUserId: USER_B,
    });
    expect(forOther).toEqual({ status: "already_used" });

    const forAnonymous = await previewSupportInvitation({} as never, "token", {
      now: NOW,
      viewerUserId: null,
    });
    expect(forAnonymous).toEqual({ status: "already_used" });
    expect(findAthleteDisplayName).toHaveBeenCalledTimes(1);
  });

  it("keeps revoked, expired, and invalid tokens terminal", async () => {
    for (const outcome of ["revoked", "expired", "superseded", "not_found"] as const) {
      resolveInvitationByTokenHash.mockResolvedValueOnce(
        outcome === "not_found"
          ? { outcome }
          : { outcome, invitation: invitation() },
      );
      const preview = await previewSupportInvitation({} as never, "token", {
        viewerUserId: USER_A,
      });
      expect(preview.status).toBe(outcome === "not_found" ? "not_found" : outcome);
    }
  });
});

describe("claimed invitation states", () => {
  let store: OwnershipStore;

  beforeEach(() => {
    vi.clearAllMocks();
    store = createMemoryOwnershipStore();
    findAthleteDisplayName.mockResolvedValue("Preview Athlete Reed");
    findStakeholderLinkForAthlete.mockResolvedValue(null);
    findActiveStakeholderLinkForUser.mockResolvedValue(null);
    insertSupportAuditEvent.mockResolvedValue(undefined);
    activateStakeholderLink.mockResolvedValue(null);
    claimInvitationForUser.mockResolvedValue(null);
  });

  async function seedUser(activeAthleteId?: string) {
    const user = await store.insertUser({
      clerkSubject: "clerk_parent",
      email: "parent@example.test",
      fullName: "Preview Parent",
    });
    if (activeAthleteId) await store.setActiveAthleteId(user.id, activeAthleteId);
    return user.id;
  }

  function acceptedBy(userId: string) {
    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "already_accepted",
      invitation: invitation({ status: "accepted", acceptedUserId: userId }),
    });
  }

  async function grantAccess(userId: string) {
    await store.insertRelationship({
      athleteId: ATHLETE_ID,
      userId,
      relationshipType: "guardian",
      permissionScope: defaultScopeForRelationship("guardian"),
      status: "active",
      createdByUserId: "owner-1",
      acceptedAt: NOW,
    });
    findActiveStakeholderLinkForUser.mockResolvedValue(
      link({ status: "active", userId, role: "guardian" }),
    );
  }

  it("maps a pending invite to open", async () => {
    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "pending",
      invitation: invitation(),
      link: link(),
      athleteDisplayName: "Preview Athlete Reed",
    });
    const preview = await previewSupportInvitation({} as never, "token", {
      viewerUserId: USER_A,
      store,
    });
    expect(preview.status).toBe("open");
  });

  it("maps an incomplete claim to recovery_required", async () => {
    const userId = await seedUser();
    acceptedBy(userId);
    const preview = await previewSupportInvitation({} as never, "token", {
      viewerUserId: userId,
      store,
    });
    expect(preview.status).toBe("recovery_required");
  });

  it("maps active access on the wrong athlete to athlete_selection_required", async () => {
    const userId = await seedUser("other-athlete");
    await grantAccess(userId);
    acceptedBy(userId);
    const preview = await previewSupportInvitation({} as never, "token", {
      viewerUserId: userId,
      store,
    });
    expect(preview.status).toBe("athlete_selection_required");
  });

  it("maps complete access on the invited athlete to complete", async () => {
    const userId = await seedUser(ATHLETE_ID);
    await grantAccess(userId);
    acceptedBy(userId);
    const preview = await previewSupportInvitation({} as never, "token", {
      viewerUserId: userId,
      store,
    });
    expect(preview.status).toBe("complete");
  });

  it("hides completion from a different claimant", async () => {
    const userId = await seedUser(ATHLETE_ID);
    await grantAccess(userId);
    acceptedBy(userId);
    const preview = await previewSupportInvitation({} as never, "token", {
      viewerUserId: USER_B,
      store,
    });
    expect(preview).toEqual({ status: "already_used" });
    expect(findActiveStakeholderLinkForUser).not.toHaveBeenCalled();
    expect(findAthleteDisplayName).not.toHaveBeenCalled();
  });

  it("does not write acceptance records when a completed invite is reopened", async () => {
    const userId = await seedUser(ATHLETE_ID);
    await grantAccess(userId);
    acceptedBy(userId);

    const reopened = await reopenCompletedSupportInvitation({} as never, store, {
      rawToken: "token",
      userId,
      now: NOW,
    });
    expect(reopened).toEqual({
      ok: true,
      destination: "/dashboard/support-team",
      mutated: false,
    });
    expect(claimInvitationForUser).not.toHaveBeenCalled();
    expect(activateStakeholderLink).not.toHaveBeenCalled();
    expect(insertSupportAuditEvent).not.toHaveBeenCalled();

    const engine = await acceptSupportInvitation({} as never, store, {
      rawToken: "token",
      userId,
      userLabel: "Preview Parent",
      now: NOW,
    });
    expect(engine.ok).toBe(true);
    expect(insertSupportAuditEvent).not.toHaveBeenCalled();
    expect(claimInvitationForUser).not.toHaveBeenCalled();
  });

  it("verifies the relationship before selection-only recovery", async () => {
    const userId = await seedUser("other-athlete");
    acceptedBy(userId);
    const order: string[] = [];
    const find = store.findActiveRelationship.bind(store);
    store.findActiveRelationship = async (nextUserId, athleteId) => {
      order.push("relationship");
      return find(nextUserId, athleteId);
    };
    const setActive = store.setActiveAthleteId.bind(store);
    store.setActiveAthleteId = async (nextUserId, athleteId) => {
      order.push("select");
      return setActive(nextUserId, athleteId);
    };

    const refused = await selectAthleteForAcceptedInvitation({} as never, store, {
      rawToken: "token",
      userId,
      now: NOW,
    });
    expect(refused).toEqual({ ok: false, reason: "recovery_required" });
    expect(order).toEqual(["relationship"]);
    expect(insertSupportAuditEvent).not.toHaveBeenCalled();

    await grantAccess(userId);
    const selected = await selectAthleteForAcceptedInvitation({} as never, store, {
      rawToken: "token",
      userId,
      now: NOW,
    });
    expect(selected).toEqual({ ok: true, athleteId: ATHLETE_ID });
    expect(order[0]).toBe("relationship");
    expect(order).toContain("select");
    expect(order.indexOf("select")).toBeGreaterThan(order.indexOf("relationship"));
    expect(claimInvitationForUser).not.toHaveBeenCalled();
    expect(insertSupportAuditEvent).not.toHaveBeenCalled();
    expect((await store.findUserById(userId))?.activeAthleteId).toBe(ATHLETE_ID);
  });
});

describe("resumable acceptance after injected failures", () => {
  let store: OwnershipStore;

  beforeEach(() => {
    vi.clearAllMocks();
    store = createMemoryOwnershipStore();
    insertSupportAuditEvent.mockResolvedValue(undefined);
    activateStakeholderLink.mockResolvedValue(link({ status: "active", userId: USER_A }));
    findStakeholderLinkForAthlete.mockResolvedValue(
      link({ status: "active", userId: USER_A }),
    );
    findActiveStakeholderLinkForUser.mockResolvedValue(null);
    revokeStakeholderLinkRecord.mockResolvedValue(null);
  });

  async function seedUser() {
    const user = await store.insertUser({
      clerkSubject: "clerk_parent",
      email: "parent@example.test",
      fullName: "Preview Parent",
    });
    return user.id;
  }

  it("finishes after a failure after claim, then rejects a different user", async () => {
    const userId = await seedUser();
    const pending = {
      outcome: "pending" as const,
      invitation: invitation(),
      link: link(),
      athleteDisplayName: "Preview Athlete Reed",
    };
    resolveInvitationByTokenHash.mockResolvedValue(pending);
    claimInvitationForUser.mockResolvedValue(invitation({ acceptedUserId: userId }));

    await expect(
      acceptSupportInvitation({} as never, store, {
        rawToken: "token",
        userId,
        userLabel: "Preview Parent",
        now: NOW,
        interruptAfter: "claim",
      }),
    ).rejects.toBeInstanceOf(InvitationAcceptanceInterrupted);

    expect(await store.findActiveRelationship(userId, ATHLETE_ID)).toBeNull();

    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "already_accepted",
      invitation: invitation({
        status: "accepted",
        acceptedUserId: userId,
      }),
    });

    const resumed = await acceptSupportInvitation({} as never, store, {
      rawToken: "token",
      userId,
      userLabel: "Preview Parent",
      now: NOW,
    });
    expect(resumed.ok).toBe(true);
    if (!resumed.ok) return;
    expect(resumed.resumed).toBe(true);
    expect(resumed.athleteId).toBe(ATHLETE_ID);

    const relationship = await store.findActiveRelationship(userId, ATHLETE_ID);
    expect(relationship?.relationshipType).toBe("guardian");
    expect(relationship?.status).toBe("active");

    const other = await acceptSupportInvitation({} as never, store, {
      rawToken: "token",
      userId: USER_B,
      userLabel: "Other",
      now: NOW,
    });
    expect(other).toEqual({ ok: false, reason: "already_used" });
  });

  it("finishes after injected failures after activation and relationship", async () => {
    const userId = await seedUser();
    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "pending",
      invitation: invitation(),
      link: link(),
      athleteDisplayName: "Preview Athlete Reed",
    });
    claimInvitationForUser.mockResolvedValue(invitation({ acceptedUserId: userId }));

    await expect(
      acceptSupportInvitation({} as never, store, {
        rawToken: "token",
        userId,
        userLabel: "Preview Parent",
        now: NOW,
        interruptAfter: "activation",
      }),
    ).rejects.toMatchObject({ step: "activation" });

    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "already_accepted",
      invitation: invitation({ status: "accepted", acceptedUserId: userId }),
    });

    await expect(
      acceptSupportInvitation({} as never, store, {
        rawToken: "token",
        userId,
        userLabel: "Preview Parent",
        now: NOW,
        interruptAfter: "relationship",
      }),
    ).rejects.toMatchObject({ step: "relationship" });

    const afterRelationship = await store.findActiveRelationship(userId, ATHLETE_ID);
    expect(afterRelationship?.relationshipType).toBe("guardian");

    const finished = await acceptSupportInvitation({} as never, store, {
      rawToken: "token",
      userId,
      userLabel: "Preview Parent",
      now: NOW,
    });
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;
    expect(finished.resumed).toBe(true);

    const again = await store.listActiveRelationshipsForUser(userId);
    expect(again.filter((row) => row.athleteId === ATHLETE_ID)).toHaveLength(1);
  });

  it("does not report success when athlete selection fails", async () => {
    const userId = await seedUser();
    store.setActiveAthleteId = vi.fn(async () => {
      throw new Error("gateway unavailable");
    });

    await expect(selectInvitedAthlete(store, userId, ATHLETE_ID)).rejects.toThrow(
      "gateway unavailable",
    );
    const user = await store.findUserById(userId);
    expect(user?.activeAthleteId).not.toBe(ATHLETE_ID);
  });

  it("re-accepts against an existing active guardian link without unique collision", async () => {
    const userId = await seedUser();
    await store.insertRelationship({
      athleteId: ATHLETE_ID,
      userId,
      relationshipType: "guardian",
      permissionScope: defaultScopeForRelationship("guardian"),
      status: "active",
      createdByUserId: "owner-1",
      acceptedAt: NOW,
    });

    findActiveStakeholderLinkForUser.mockResolvedValue(
      link({ id: "existing-active", status: "active", userId, role: "guardian" }),
    );
    revokeStakeholderLinkRecord.mockResolvedValue(
      link({ id: "link-1", status: "revoked" }),
    );
    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "pending",
      invitation: invitation({ stakeholderLinkId: "link-1" }),
      link: link({ id: "link-1" }),
      athleteDisplayName: "Preview Athlete Reed",
    });
    claimInvitationForUser.mockResolvedValue(
      invitation({ acceptedUserId: userId, stakeholderLinkId: "link-1" }),
    );

    const outcome = await acceptSupportInvitation({} as never, store, {
      rawToken: "token",
      userId,
      userLabel: "Preview Parent",
      now: NOW,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.linkId).toBe("existing-active");
    expect(activateStakeholderLink).not.toHaveBeenCalled();
    expect(revokeStakeholderLinkRecord).toHaveBeenCalled();

    await selectInvitedAthlete(store, userId, ATHLETE_ID);
    const user = await store.findUserById(userId);
    expect(user?.activeAthleteId).toBe(ATHLETE_ID);
  });

  it("resumes after the invite link was revoked in favor of an existing active link", async () => {
    const userId = await seedUser();
    await store.insertRelationship({
      athleteId: ATHLETE_ID,
      userId,
      relationshipType: "guardian",
      permissionScope: defaultScopeForRelationship("guardian"),
      status: "active",
      createdByUserId: "owner-1",
      acceptedAt: NOW,
    });

    findActiveStakeholderLinkForUser.mockResolvedValue(
      link({ id: "existing-active", status: "active", userId, role: "guardian" }),
    );
    findStakeholderLinkForAthlete.mockResolvedValue(
      link({ id: "link-1", status: "revoked", userId }),
    );
    resolveInvitationByTokenHash.mockResolvedValue({
      outcome: "already_accepted",
      invitation: invitation({
        status: "accepted",
        acceptedUserId: userId,
        stakeholderLinkId: "link-1",
      }),
    });

    const outcome = await acceptSupportInvitation({} as never, store, {
      rawToken: "token",
      userId,
      userLabel: "Preview Parent",
      now: NOW,
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.linkId).toBe("existing-active");
    expect(outcome.resumed).toBe(true);
    expect(activateStakeholderLink).not.toHaveBeenCalled();
  });
});
