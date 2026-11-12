/**
 * Autopilot mutation authorization against a real non-production Postgres.
 *
 * Drives the customer API route and server actions with a stubbed Clerk
 * session, so the real ownership store, relationship ceilings and guarded
 * writes decide every outcome. Skips unless the database is asserted
 * non-production.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, or } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import {
  athleteGraphSnapshots,
  athleteUserRelationships,
  athletes,
  autopilotActions,
  ownershipAuditEvents,
  reviewEvents,
  trainingSessions,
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

describe.skipIf(!databaseReady)("Autopilot mutation authorization (postgres)", () => {
  let db: ReturnType<typeof getDb>;
  /** Each extra client stands in for another server instance with its own connection. */
  const otherInstances: postgres.Sql[] = [];
  function otherInstance(): ReturnType<typeof getDb> {
    const client = postgres(databaseUrl, { prepare: false, max: 1 });
    otherInstances.push(client);
    return drizzle(client, { schema }) as unknown as ReturnType<typeof getDb>;
  }
  const stamp = randomUUID().slice(0, 8);
  const person = (role: string): Person => ({
    userId: randomUUID(),
    subject: `user_autopilot_${role}_${stamp}`,
  });
  const owner = person("owner");
  const guardian = person("guardian");
  const coach = person("coach");
  const stranger = person("stranger");
  const revokable = person("revokable");
  const athleteA = randomUUID();
  const athleteB = randomUUID();
  const athleteC = randomUUID();
  const allUsers = [owner, guardian, coach, stranger, revokable];
  const allAthletes = [athleteA, athleteB, athleteC];

  async function cleanup() {
    await db.delete(reviewEvents).where(inArray(reviewEvents.athleteId, allAthletes));
    await db.delete(trainingSessions).where(inArray(trainingSessions.athleteId, allAthletes));
    await db
      .delete(athleteGraphSnapshots)
      .where(inArray(athleteGraphSnapshots.athleteId, allAthletes));
    await db.delete(autopilotActions).where(inArray(autopilotActions.athleteId, allAthletes));
    await db
      .delete(ownershipAuditEvents)
      .where(
        or(
          inArray(ownershipAuditEvents.athleteId, allAthletes),
          inArray(
            ownershipAuditEvents.actorUserId,
            allUsers.map((u) => u.userId),
          ),
        ),
      );
    await db
      .delete(athleteUserRelationships)
      .where(inArray(athleteUserRelationships.athleteId, allAthletes));
    await db
      .update(users)
      .set({ activeAthleteId: null })
      .where(inArray(users.id, allUsers.map((u) => u.userId)));
    await db.delete(athletes).where(inArray(athletes.id, allAthletes));
    await db.delete(users).where(inArray(users.id, allUsers.map((u) => u.userId)));
  }

  async function relate(
    who: Person,
    athleteId: string,
    relationshipType: "athlete_self" | "guardian" | "coach",
  ) {
    const [row] = await db
      .insert(athleteUserRelationships)
      .values({
        athleteId,
        userId: who.userId,
        relationshipType,
        permissionScope: defaultScopeForRelationship(relationshipType),
        status: "active",
        acceptedAt: new Date(),
      })
      .returning({ id: athleteUserRelationships.id });
    return row!.id;
  }

  async function revoke(relationshipId: string) {
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.id, relationshipId));
  }

  async function newAction(
    athleteId: string,
    overrides: Partial<typeof autopilotActions.$inferInsert> = {},
  ) {
    const [row] = await db
      .insert(autopilotActions)
      .values({
        athleteId,
        actionKey: `synthetic-${randomUUID().slice(0, 8)}`,
        category: "training",
        title: "Synthetic acceptance drill",
        description: "Synthetic fixture action",
        whyItMatters: "Synthetic fixture",
        instructions: "Synthetic fixture",
        expectedOutcome: "Synthetic fixture",
        ...overrides,
      })
      .returning();
    return row!;
  }

  async function actionRow(id: string) {
    const [row] = await db.select().from(autopilotActions).where(eq(autopilotActions.id, id));
    return row!;
  }

  async function sessionsFor(athleteId: string) {
    return db.select().from(trainingSessions).where(eq(trainingSessions.athleteId, athleteId));
  }

  function signInAs(who: Person) {
    authMock.mockResolvedValue({ userId: who.subject });
  }

  async function postStatus(actionId: string, body: Record<string, unknown>) {
    const { POST } = await import("@/app/api/autopilot-actions/[actionId]/status/route");
    const response = await POST(
      new Request(`http://localhost/api/autopilot-actions/${actionId}/status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ actionId }) },
    );
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  }

  let revokableRelationshipId = "";

  beforeAll(async () => {
    db = getDb();
    await cleanup();
    for (const who of allUsers) {
      await db.insert(users).values({
        id: who.userId,
        email: `${who.subject}@synthetic.preview.athletehouze.test`,
        fullName: `Synthetic ${who.subject}`,
        role: who === guardian ? "guardian" : "athlete",
        clerkSubject: who.subject,
      });
    }
    const athleteRows = [
      { id: athleteA, userId: owner.userId, primarySport: "football" },
      { id: athleteB, userId: stranger.userId, primarySport: "basketball" },
      { id: athleteC, userId: revokable.userId, primarySport: "volleyball" },
    ];
    for (const row of athleteRows) {
      await db.insert(athletes).values({
        ...row,
        gradYear: 2027,
        displayName: `Synthetic Autopilot ${row.primarySport} ${stamp}`,
        classification: "adult",
      });
    }
    await relate(owner, athleteA, "athlete_self");
    await relate(guardian, athleteA, "guardian");
    await relate(coach, athleteA, "coach");
    await relate(stranger, athleteB, "athlete_self");
    revokableRelationshipId = await relate(revokable, athleteC, "athlete_self");
    await db.update(users).set({ activeAthleteId: athleteA }).where(eq(users.id, owner.userId));
    await db.update(users).set({ activeAthleteId: athleteB }).where(eq(users.id, stranger.userId));
    await db.update(users).set({ activeAthleteId: athleteC }).where(eq(users.id, revokable.userId));
  });

  afterAll(async () => {
    await cleanup();
    await Promise.all(otherInstances.map((client) => client.end()));
  });

  beforeEach(() => {
    authMock.mockReset();
  });

  it("lets the athlete complete their own action once, and replays without a second record", async () => {
    const action = await newAction(athleteA);
    signInAs(owner);

    const first = await postStatus(action.id, { status: "completed", payload: { durationMinutes: 30 } });
    expect(first.status).toBe(200);
    expect((await actionRow(action.id)).status).toBe("completed");

    const replay = await postStatus(action.id, { status: "completed" });
    expect(replay.status).toBe(200);
    expect(replay.body.alreadyCompleted).toBe(true);

    const sessions = (await sessionsFor(athleteA)).filter((s) => s.focus === action.title);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.durationMinutes).toBe(30);
  });

  it("hides another athlete's action exactly like a missing one", async () => {
    const action = await newAction(athleteA);
    signInAs(stranger);

    const foreign = await postStatus(action.id, { status: "completed" });
    const missing = await postStatus(randomUUID(), { status: "completed" });
    const malformed = await postStatus("not-a-uuid", { status: "completed" });

    for (const response of [foreign, missing, malformed]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: "Not found" });
    }
    expect((await actionRow(action.id)).status).toBe("todo");
  });

  it("denies a coach any Autopilot write, including status changes", async () => {
    const action = await newAction(athleteA);
    signInAs(coach);

    expect((await postStatus(action.id, { status: "completed" })).status).toBe(404);
    expect((await postStatus(action.id, { status: "in_progress" })).status).toBe(404);

    const { completeAction, approveAction } = await import("@/app/actions/autopilot-actions");
    expect((await completeAction(action.id)).success).toBe(false);
    expect((await approveAction(action.id)).success).toBe(false);

    const row = await actionRow(action.id);
    expect(row.status).toBe("todo");
    expect(row.approvalStatus).toBe("draft");
  });

  it("lets a guardian review but not record the athlete's completion", async () => {
    const action = await newAction(athleteA, {
      humanReviewRequired: true,
      approvalStatus: "needs_review",
      status: "submitted",
    });
    signInAs(guardian);

    expect((await postStatus(action.id, { status: "completed" })).status).toBe(404);

    const { approveAction } = await import("@/app/actions/autopilot-actions");
    expect(await approveAction(action.id)).toEqual({ success: true });
    const row = await actionRow(action.id);
    expect(row.approvalStatus).toBe("approved");
    expect(row.status).toBe("in_progress");
  });

  it("keeps the human-review rule: no self-approval and no completion before approval", async () => {
    const action = await newAction(athleteA, {
      humanReviewRequired: true,
      approvalStatus: "needs_review",
      status: "submitted",
    });
    signInAs(owner);

    const { approveAction, completeAction } = await import("@/app/actions/autopilot-actions");
    expect((await approveAction(action.id)).success).toBe(false);
    expect((await completeAction(action.id)).success).toBe(false);
    expect((await postStatus(action.id, { status: "completed" })).status).toBe(400);

    const row = await actionRow(action.id);
    expect(row.approvalStatus).toBe("needs_review");
    expect(row.status).toBe("submitted");
  });

  it("refuses status writes that would skip the review flow", async () => {
    const action = await newAction(athleteA);
    signInAs(owner);

    expect((await postStatus(action.id, { status: "submitted" })).status).toBe(400);
    expect((await postStatus(action.id, { status: "needs_review" })).status).toBe(400);
    expect((await postStatus(action.id, { status: "in_progress" })).status).toBe(200);
    expect((await actionRow(action.id)).status).toBe("in_progress");
  });

  it("rejects a stale tab without writing", async () => {
    const action = await newAction(athleteA);
    signInAs(owner);

    const wrongAthlete = await postStatus(action.id, {
      status: "completed",
      expectedAthleteId: athleteB,
    });
    expect(wrongAthlete.status).toBe(409);
    expect(wrongAthlete.body.code).toBe("STALE_ATHLETE");

    await db.update(users).set({ activeAthleteId: null }).where(eq(users.id, owner.userId));
    try {
      const switched = await postStatus(action.id, {
        status: "completed",
        expectedAthleteId: athleteA,
      });
      expect(switched.status).toBe(409);
    } finally {
      await db.update(users).set({ activeAthleteId: athleteA }).where(eq(users.id, owner.userId));
    }
    expect((await actionRow(action.id)).status).toBe("todo");

    const current = await postStatus(action.id, {
      status: "completed",
      expectedAthleteId: athleteA,
    });
    expect(current.status).toBe(200);
  });

  it(
    "completes a concurrent double submit exactly once",
    async () => {
      const action = await newAction(athleteA, { title: `Concurrent drill ${stamp}` });
      signInAs(owner);

      // The Node pool used by this route has max: 1, so these two calls queue
      // on one connection. Each completion, including the replay, rebuilds the
      // athlete graph inside the transaction. Six queued rebuilds on the P3 QA
      // database measured 39.7s and exceeded the 30s suite default without
      // adding lock concurrency. Two callers are the double submit. The next
      // test uses separate connections for the multi-writer proof.
      const results = await Promise.all(
        Array.from({ length: 2 }, () => postStatus(action.id, { status: "completed" })),
      );
      for (const result of results) expect(result.status).toBe(200);

      const sessions = (await sessionsFor(athleteA)).filter((s) => s.focus === action.title);
      expect(sessions).toHaveLength(1);
      expect((await actionRow(action.id)).status).toBe("completed");
    },
    // Two queued rebuilds on P3 QA measured 17s, 25s, and 17s. Six callers
    // measured 39.7s. 60s is only this integration test.
    60_000,
  );

  it("completes exactly once when separate server instances submit at the same time", async () => {
    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const [ownerRelationship] = await db
      .select({ id: athleteUserRelationships.id })
      .from(athleteUserRelationships)
      .where(
        and(
          eq(athleteUserRelationships.athleteId, athleteA),
          eq(athleteUserRelationships.userId, owner.userId),
          eq(athleteUserRelationships.status, "active"),
        ),
      );
    const actor = { userId: owner.userId, athleteId: athleteA, relationshipId: ownerRelationship!.id };
    const action = await newAction(athleteA, { title: `Multi-instance drill ${stamp}` });

    const instances = [db, otherInstance(), otherInstance(), otherInstance()];
    const results = await Promise.allSettled(
      instances.map((instance) => completeAutopilotAction(instance, actor, action.id)),
    );
    for (const result of results) expect(result.status).toBe("fulfilled");

    const sessions = (await sessionsFor(athleteA)).filter((s) => s.focus === action.title);
    expect(sessions).toHaveLength(1);
    expect((await actionRow(action.id)).status).toBe("completed");
  });

  it("stops a write whose relationship was revoked after the authorization check", async () => {
    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const { updateAutopilotActionStatus } = await import("@/lib/autopilot/update-action-status");
    const { OwnershipAuthorizationError } = await import("@/lib/auth/internal-user");
    const action = await newAction(athleteC, { title: `Revoked drill ${stamp}` });
    const actor = {
      userId: revokable.userId,
      athleteId: athleteC,
      relationshipId: revokableRelationshipId,
    };

    await revoke(revokableRelationshipId);

    await expect(completeAutopilotAction(db, actor, action.id)).rejects.toBeInstanceOf(
      OwnershipAuthorizationError,
    );
    await expect(
      updateAutopilotActionStatus(db, actor, action.id, "in_progress"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);

    signInAs(revokable);
    expect((await postStatus(action.id, { status: "completed" })).status).toBe(404);

    expect((await actionRow(action.id)).status).toBe("todo");
    expect((await sessionsFor(athleteC)).filter((s) => s.focus === action.title)).toHaveLength(0);
  });

  it("waits for an in-flight revocation and then refuses the completion", async () => {
    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const { OwnershipAuthorizationError } = await import("@/lib/auth/internal-user");
    const relationshipId = await relate(revokable, athleteC, "athlete_self");
    const action = await newAction(athleteC, { title: `Blocked drill ${stamp}` });
    const actor = { userId: revokable.userId, athleteId: athleteC, relationshipId };

    let commitRevocation!: () => void;
    const revocationMayCommit = new Promise<void>((resolve) => (commitRevocation = resolve));
    let revocationWritten!: () => void;
    const revocationIsWritten = new Promise<void>((resolve) => (revocationWritten = resolve));
    const revoker = otherInstance();
    const revocation = revoker.transaction(async (tx) => {
      await tx
        .update(athleteUserRelationships)
        .set({ status: "revoked", revokedAt: new Date() })
        .where(eq(athleteUserRelationships.id, relationshipId));
      revocationWritten();
      await revocationMayCommit;
    });
    await revocationIsWritten;

    let settled = false;
    const completion = completeAutopilotAction(db, actor, action.id).finally(() => {
      settled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(settled, "completion waits on the relationship lock").toBe(false);

    commitRevocation();
    await revocation;
    await expect(completion).rejects.toBeInstanceOf(OwnershipAuthorizationError);
    expect((await actionRow(action.id)).status).toBe("todo");
  });

  it("leaves no partial completion when completion and revocation race", async () => {
    const { completeAutopilotAction } = await import("@/lib/autopilot/complete-action");
    const revoker = otherInstance();
    for (let round = 0; round < 8; round += 1) {
      const relationshipId = await relate(revokable, athleteC, "athlete_self");
      const action = await newAction(athleteC, { title: `Race ${round} ${stamp}` });
      const actor = { userId: revokable.userId, athleteId: athleteC, relationshipId };

      const [completion] = await Promise.allSettled([
        completeAutopilotAction(db, actor, action.id),
        revoker
          .update(athleteUserRelationships)
          .set({ status: "revoked", revokedAt: new Date() })
          .where(eq(athleteUserRelationships.id, relationshipId)),
      ]);

      const row = await actionRow(action.id);
      const sessions = await db
        .select()
        .from(trainingSessions)
        .where(
          and(eq(trainingSessions.athleteId, athleteC), eq(trainingSessions.focus, action.title)),
        );
      if (completion.status === "fulfilled") {
        expect(row.status).toBe("completed");
        expect(sessions).toHaveLength(1);
      } else {
        expect(row.status).toBe("todo");
        expect(sessions).toHaveLength(0);
      }
    }
  });

  it("stops a review whose reviewer relationship was revoked", async () => {
    const reviewerRelationship = await relate(revokable, athleteA, "guardian");
    const action = await newAction(athleteA, {
      humanReviewRequired: true,
      approvalStatus: "needs_review",
      status: "submitted",
    });
    const { approveEntity } = await import("@/lib/reviews/review-entity");
    const { OwnershipAuthorizationError } = await import("@/lib/auth/internal-user");
    await revoke(reviewerRelationship);

    await expect(
      approveEntity(db, "autopilot_action", action.id, undefined, {
        athleteId: athleteA,
        actor: {
          userId: revokable.userId,
          athleteId: athleteA,
          relationshipId: reviewerRelationship,
        },
      }),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);

    signInAs(revokable);
    const { approveAction } = await import("@/app/actions/autopilot-actions");
    expect((await approveAction(action.id)).success).toBe(false);
    expect((await actionRow(action.id)).approvalStatus).toBe("needs_review");
  });
});
