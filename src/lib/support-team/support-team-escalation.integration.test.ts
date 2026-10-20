/**
 * Support-team privilege escalation against a real non-production Postgres.
 *
 * Calls the real server actions with a stubbed Clerk session, so the stored
 * relationship ceilings decide every outcome. A coach must not be able to
 * invite anyone (including a second identity of their own as guardian) or
 * change any member's role, and the database must show no trace of the
 * attempt. Skips unless the database is asserted non-production.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray, or } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db/client";
import {
  athleteGraphAuditEvents,
  athleteStakeholderInvitations,
  athleteStakeholderLinks,
  athleteUserRelationships,
  athletes,
  ownershipAuditEvents,
  users,
} from "@/db/schema";
import { defaultScopeForRelationship } from "@/lib/auth/permission-scopes";
import {
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  isClassifiedProductionDatabase,
  previewDatabaseAssertionAccepted,
} from "@/lib/deployment/preview-environment";

const authMock = vi.hoisted(() => vi.fn());

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: vi.fn().mockResolvedValue(null),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const databaseReady =
  previewDatabaseAssertionAccepted(process.env.PREVIEW_DATABASE_ASSERTION) &&
  Boolean(databaseUrl) &&
  !isClassifiedProductionDatabase(
    databaseUrl,
    process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT ??
      PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  );

type Person = { userId: string; subject: string };

describe.skipIf(!databaseReady)("Support-team escalation (postgres)", () => {
  let db: ReturnType<typeof getDb>;
  const stamp = randomUUID().slice(0, 8);
  const person = (role: string): Person => ({
    userId: randomUUID(),
    subject: `user_support_escalation_${role}_${stamp}`,
  });
  const owner = person("owner");
  const coach = person("coach");
  const athleteId = randomUUID();
  const allUsers = [owner, coach];

  async function cleanup() {
    await db.delete(athleteGraphAuditEvents).where(eq(athleteGraphAuditEvents.athleteId, athleteId));
    await db
      .delete(athleteStakeholderInvitations)
      .where(eq(athleteStakeholderInvitations.athleteId, athleteId));
    await db.delete(athleteStakeholderLinks).where(eq(athleteStakeholderLinks.athleteId, athleteId));
    await db
      .delete(ownershipAuditEvents)
      .where(
        or(
          eq(ownershipAuditEvents.athleteId, athleteId),
          inArray(
            ownershipAuditEvents.actorUserId,
            allUsers.map((u) => u.userId),
          ),
        ),
      );
    await db
      .delete(athleteUserRelationships)
      .where(eq(athleteUserRelationships.athleteId, athleteId));
    await db
      .update(users)
      .set({ activeAthleteId: null })
      .where(inArray(users.id, allUsers.map((u) => u.userId)));
    await db.delete(athletes).where(eq(athletes.id, athleteId));
    await db.delete(users).where(inArray(users.id, allUsers.map((u) => u.userId)));
  }

  async function relationshipsFor(who: Person) {
    return db
      .select({
        type: athleteUserRelationships.relationshipType,
        status: athleteUserRelationships.status,
      })
      .from(athleteUserRelationships)
      .where(eq(athleteUserRelationships.userId, who.userId));
  }

  async function invitationCount() {
    const rows = await db
      .select({ id: athleteStakeholderInvitations.id })
      .from(athleteStakeholderInvitations)
      .where(eq(athleteStakeholderInvitations.athleteId, athleteId));
    return rows.length;
  }

  function signInAs(who: Person) {
    authMock.mockResolvedValue({ userId: who.subject });
  }

  beforeAll(async () => {
    db = getDb();
    await cleanup();
    for (const who of allUsers) {
      await db.insert(users).values({
        id: who.userId,
        email: `${who.subject}@synthetic.preview.athletehouze.test`,
        fullName: `Synthetic ${who.subject}`,
        role: "athlete",
        clerkSubject: who.subject,
      });
    }
    await db.insert(athletes).values({
      id: athleteId,
      userId: owner.userId,
      primarySport: "football",
      gradYear: 2027,
      displayName: `Synthetic Escalation football ${stamp}`,
      classification: "adult",
    });
    for (const [who, relationshipType] of [
      [owner, "athlete_self"],
      [coach, "coach"],
    ] as const) {
      await db.insert(athleteUserRelationships).values({
        athleteId,
        userId: who.userId,
        relationshipType,
        permissionScope: defaultScopeForRelationship(relationshipType),
        status: "active",
        acceptedAt: new Date(),
      });
      await db.update(users).set({ activeAthleteId: athleteId }).where(eq(users.id, who.userId));
    }
  });

  afterAll(async () => {
    await cleanup();
  });

  beforeEach(() => {
    authMock.mockReset();
  });

  it("refuses every invite a coach attempts, including a guardian invite", async () => {
    const { inviteSupportMemberAction } = await import("@/app/actions/support-team-actions");
    signInAs(coach);
    for (const role of ["guardian", "coach", "trainer", "operator"] as const) {
      const result = await inviteSupportMemberAction({ role, expectedAthleteId: athleteId });
      expect(result.success, `coach invite as ${role}`).toBe(false);
    }
    expect(await invitationCount()).toBe(0);
    expect(await relationshipsFor(coach)).toEqual([{ type: "coach", status: "active" }]);
  });

  it("refuses a coach changing any member's role, their own included", async () => {
    const { changeSupportMemberRoleAction } = await import("@/app/actions/support-team-actions");
    signInAs(coach);
    const links = await db
      .select({ id: athleteStakeholderLinks.id })
      .from(athleteStakeholderLinks)
      .where(eq(athleteStakeholderLinks.athleteId, athleteId));
    for (const linkId of [...links.map((l) => l.id), randomUUID()]) {
      const result = await changeSupportMemberRoleAction({
        linkId,
        newRole: "guardian",
        expectedAthleteId: athleteId,
      });
      expect(result.success).toBe(false);
    }
    expect(await relationshipsFor(coach)).toEqual([{ type: "coach", status: "active" }]);
  });

  it("lets the athlete invite, which shows the coach refusal is a permission decision", async () => {
    const { inviteSupportMemberAction } = await import("@/app/actions/support-team-actions");
    signInAs(owner);
    const result = await inviteSupportMemberAction({ role: "guardian", expectedAthleteId: athleteId });
    expect(result.success).toBe(true);
    expect(await invitationCount()).toBe(1);
  });
});
