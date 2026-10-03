import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  athleteDeliveryItems,
  athleteUserRelationships,
  athletes,
  evidenceReceipts,
  operatingConsents,
  operatingJobEvents,
  operatingJobs,
  users,
} from "@/db/schema";
import { HUMAN_REVIEW_TASK_TYPES } from "./types";
import { authorizeOperatingJob, OperatingAuthorizationError } from "./authorization";
import { createOperatingJob } from "./create";
import { beginOperatingPlanning, operatingPlanHash, recordOperatingProposal } from "./planning";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";
const enabled = { env: { OPERATING_JOBS_ENABLED: "true" } };
const providerName = "planner";
const plan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};

function assertLocalTestUrl(url: string): void {
  const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("operating authorization tests refuse non-local databases");
  }
}

function planHashOf(value: { planHash?: unknown } | null | undefined): string {
  return typeof value?.planHash === "string" ? value.planHash : "";
}

describe.skipIf(!databaseUrl)("operating authorization on disposable postgres", () => {
  const sqlClient = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sqlClient, { schema });
  const createdUserIds: string[] = [];

  beforeAll(() => {
    assertLocalTestUrl(databaseUrl);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      const athleteRows = await db
        .select({ id: athletes.id })
        .from(athletes)
        .where(inArray(athletes.userId, createdUserIds));
      const athleteIds = athleteRows.map((row) => row.id);
      await db.delete(athleteUserRelationships).where(
        athleteIds.length > 0
          ? or(
              inArray(athleteUserRelationships.userId, createdUserIds),
              inArray(athleteUserRelationships.athleteId, athleteIds),
            )
          : inArray(athleteUserRelationships.userId, createdUserIds),
      );
      for (const userId of createdUserIds) {
        await db.delete(athletes).where(eq(athletes.userId, userId));
        await db.delete(users).where(eq(users.id, userId));
      }
    }
    await sqlClient.end();
  });

  async function seedUser(label: string) {
    const [user] = await db
      .insert(users)
      .values({
        email: `${label}-${randomUUID()}@example.invalid`,
        fullName: label,
        role: "athlete",
      })
      .returning();
    createdUserIds.push(user.id);
    return user;
  }

  async function seedAthlete(label: string) {
    const user = await seedUser(label);
    const [athlete] = await db
      .insert(athletes)
      .values({ userId: user.id, gradYear: 2028, displayName: label })
      .returning();
    const [consent] = await db
      .insert(operatingConsents)
      .values({
        athleteId: athlete.id,
        userId: user.id,
        scope: "operating_jobs",
        status: "active",
        grantedAt: new Date(),
      })
      .returning();
    await db.insert(athleteUserRelationships).values({
      athleteId: athlete.id,
      userId: user.id,
      relationshipType: "athlete_self",
      status: "active",
      acceptedAt: new Date(),
    });
    return { user, athlete, consent };
  }

  async function awaitProposal(
    seeded: Awaited<ReturnType<typeof seedAthlete>>,
    taskType: string,
  ) {
    const queued = await createOperatingJob(
      db,
      {
        athleteId: seeded.athlete.id,
        userId: seeded.user.id,
        objective: `Authorize ${taskType}`,
        taskType,
        idempotencyKey: `auth-${randomUUID()}`,
        consentId: seeded.consent.id,
      },
      enabled,
    );
    await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, plan },
      enabled,
    );
    return { queued, recorded, expectedPlanHash: planHashOf(recorded.resultRef) };
  }

  async function eventsFor(jobId: string) {
    return db
      .select()
      .from(operatingJobEvents)
      .where(eq(operatingJobEvents.jobId, jobId))
      .orderBy(asc(operatingJobEvents.createdAt), asc(operatingJobEvents.id));
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingAuthorizationError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  it("authorizes the exact reviewed baseline plan and does not execute", async () => {
    const seeded = await seedAthlete("auth-baseline");
    const prepared = await awaitProposal(seeded, "baseline_measurement");
    const authorized = await authorizeOperatingJob(
      db,
      {
        jobId: prepared.queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.user.id,
        expectedPlanHash: prepared.expectedPlanHash,
      },
      enabled,
    );
    const events = await eventsFor(prepared.queued.id);
    const evidence = await db
      .select({ id: evidenceReceipts.id })
      .from(evidenceReceipts)
      .where(eq(evidenceReceipts.jobId, prepared.queued.id));
    const deliveries = await db
      .select({ id: athleteDeliveryItems.id })
      .from(athleteDeliveryItems)
      .where(eq(athleteDeliveryItems.jobId, prepared.queued.id));
    expect(authorized.state).toBe("authorized");
    expect(authorized.authorizationPlanHash).toBe(prepared.expectedPlanHash);
    expect(authorized.authorizationPlanHash).toBe(operatingPlanHash(plan));
    expect(planHashOf(authorized.resultRef)).toBe(prepared.expectedPlanHash);
    expect(authorized.proposalVersion).toBe(1);
    expect(authorized.reviewState).toBe("not_required");
    expect(authorized.authorizationPolicy).toBe("internal_safe");
    expect(authorized.approvedProposalHash).toBeNull();
    expect(authorized.attemptCount).toBe(0);
    expect(authorized.lockedBy).toBeNull();
    expect(authorized.heartbeatAt).toBeInstanceOf(Date);
    expect(authorized.resultRef).toEqual(prepared.recorded.resultRef);
    expect(evidence).toHaveLength(0);
    expect(deliveries).toHaveLength(0);
    expect(events.map((event) => [event.fromState, event.toState])).toEqual([
      [null, "queued"],
      ["queued", "planning"],
      ["planning", "awaiting_authorization"],
      ["awaiting_authorization", "authorized"],
    ]);
    const decision = events[3]?.detail as Record<string, unknown>;
    expect(Object.keys(decision).sort()).toEqual(["actorUserId", "planHash", "proposalVersion"]);
    expect(decision.planHash).toBe(prepared.expectedPlanHash);
    expect(decision.actorUserId).toBe(seeded.user.id);
    expect(decision.proposalVersion).toBe(1);
    expect(JSON.stringify(decision)).not.toContain(plan.summary);
  });

  it("authorizes human-review and unknown tasks without approving review", async () => {
    for (const taskType of [...HUMAN_REVIEW_TASK_TYPES, "totally_unknown_future_action"]) {
      const seeded = await seedAthlete(`auth-${taskType}`);
      const prepared = await awaitProposal(seeded, taskType);
      const authorized = await authorizeOperatingJob(
        db,
        {
          jobId: prepared.queued.id,
          athleteId: seeded.athlete.id,
          actorUserId: seeded.user.id,
          expectedPlanHash: prepared.expectedPlanHash,
        },
        enabled,
      );
      expect(authorized.state).toBe("authorized");
      expect(authorized.authorizationPolicy).toBe("human_review_required");
      expect(authorized.reviewState).toBe("proposed");
      expect(authorized.approvedProposalHash).toBeNull();
      expect(authorized.authorizationPlanHash).toBe(prepared.expectedPlanHash);
    }
  });

  it("replays an exact authorization without a second event", async () => {
    const seeded = await seedAthlete("auth-replay");
    const prepared = await awaitProposal(seeded, "baseline_measurement");
    const request = {
      jobId: prepared.queued.id,
      athleteId: seeded.athlete.id,
      actorUserId: seeded.user.id,
      expectedPlanHash: prepared.expectedPlanHash,
    };
    const first = await authorizeOperatingJob(db, request, enabled);
    const second = await authorizeOperatingJob(db, request, enabled);
    const events = await eventsFor(prepared.queued.id);
    expect(second.id).toBe(first.id);
    expect(second.state).toBe("authorized");
    expect(second.authorizationPlanHash).toBe(first.authorizationPlanHash);
    expect(second.proposalVersion).toBe(1);
    expect(second.resultRef).toEqual(first.resultRef);
    expect(second.updatedAt).toEqual(first.updatedAt);
    expect(second.heartbeatAt).toEqual(first.heartbeatAt);
    expect(events.filter((event) => event.toState === "authorized")).toHaveLength(1);
  });

  it("rejects a different hash after authorization without replacing the stored hash", async () => {
    const seeded = await seedAthlete("auth-hash-conflict");
    const prepared = await awaitProposal(seeded, "baseline_measurement");
    const first = await authorizeOperatingJob(
      db,
      {
        jobId: prepared.queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.user.id,
        expectedPlanHash: prepared.expectedPlanHash,
      },
      enabled,
    );
    const otherHash = operatingPlanHash({ ...plan, proposedAction: "A different action" });
    const error = await authorizeOperatingJob(
      db,
      {
        jobId: prepared.queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.user.id,
        expectedPlanHash: otherHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.queued.id);
    expect(error).toMatchObject({ code: "authorization_conflict" });
    expect(error?.message).not.toContain(plan.summary);
    expect(stored?.authorizationPlanHash).toBe(first.authorizationPlanHash);
    expect(stored?.state).toBe("authorized");
    expect((await eventsFor(prepared.queued.id)).filter((event) => event.toState === "authorized")).toHaveLength(1);
  });

  it("rejects authorization replay after consent or relationship revocation", async () => {
    const consentCase = await seedAthlete("auth-replay-consent");
    const consentPrepared = await awaitProposal(consentCase, "baseline_measurement");
    const consentAuthorized = await authorizeOperatingJob(
      db,
      {
        jobId: consentPrepared.queued.id,
        athleteId: consentCase.athlete.id,
        actorUserId: consentCase.user.id,
        expectedPlanHash: consentPrepared.expectedPlanHash,
      },
      enabled,
    );
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentError = await authorizeOperatingJob(
      db,
      {
        jobId: consentPrepared.queued.id,
        athleteId: consentCase.athlete.id,
        actorUserId: consentCase.user.id,
        expectedPlanHash: consentPrepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const consentStored = await storedJob(consentPrepared.queued.id);
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect(consentStored?.state).toBe("authorized");
    expect(consentStored?.authorizationPlanHash).toBe(consentAuthorized.authorizationPlanHash);
    expect(consentError?.message).not.toContain(plan.summary);

    const relationshipCase = await seedAthlete("auth-replay-relationship");
    const relationshipPrepared = await awaitProposal(relationshipCase, "baseline_measurement");
    await authorizeOperatingJob(
      db,
      {
        jobId: relationshipPrepared.queued.id,
        athleteId: relationshipCase.athlete.id,
        actorUserId: relationshipCase.user.id,
        expectedPlanHash: relationshipPrepared.expectedPlanHash,
      },
      enabled,
    );
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, relationshipCase.athlete.id));
    const relationshipError = await authorizeOperatingJob(
      db,
      {
        jobId: relationshipPrepared.queued.id,
        athleteId: relationshipCase.athlete.id,
        actorUserId: relationshipCase.user.id,
        expectedPlanHash: relationshipPrepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const relationshipStored = await storedJob(relationshipPrepared.queued.id);
    expect(relationshipError).toMatchObject({ code: "unauthorized_athlete" });
    expect(relationshipStored?.state).toBe("authorized");
    expect(relationshipStored?.authorizationPlanHash).toBe(relationshipPrepared.expectedPlanHash);
    expect(
      (await eventsFor(relationshipPrepared.queued.id)).filter((event) => event.toState === "authorized"),
    ).toHaveLength(1);
  });

  it("rejects a different user even when that user has an active relationship", async () => {
    const owner = await seedAthlete("auth-owner");
    const other = await seedUser("auth-coach");
    await db.insert(athleteUserRelationships).values({
      athleteId: owner.athlete.id,
      userId: other.id,
      relationshipType: "coach",
      status: "active",
      acceptedAt: new Date(),
    });
    const prepared = await awaitProposal(owner, "baseline_measurement");
    const error = await authorizeOperatingJob(
      db,
      {
        jobId: prepared.queued.id,
        athleteId: owner.athlete.id,
        actorUserId: other.id,
        expectedPlanHash: prepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.queued.id);
    expect(error).toMatchObject({ code: "unauthorized_actor" });
    expect(error?.message).not.toContain(plan.summary);
    expect(error?.message).not.toContain(prepared.expectedPlanHash);
    expect(stored?.state).toBe("awaiting_authorization");
    expect(stored?.authorizationPlanHash).toBeNull();
    expect((await eventsFor(prepared.queued.id)).some((event) => event.toState === "authorized")).toBe(false);
  });

  it("does not expose a job for the wrong athlete", async () => {
    const owner = await seedAthlete("auth-athlete-owner");
    const other = await seedAthlete("auth-athlete-other");
    const prepared = await awaitProposal(owner, "baseline_measurement");
    const error = await authorizeOperatingJob(
      db,
      {
        jobId: prepared.queued.id,
        athleteId: other.athlete.id,
        actorUserId: owner.user.id,
        expectedPlanHash: prepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.queued.id);
    expect(error).toMatchObject({ code: "not_found" });
    expect(error?.message).not.toContain(plan.summary);
    expect(stored?.state).toBe("awaiting_authorization");
    expect(stored?.authorizationPlanHash).toBeNull();
    expect((await eventsFor(prepared.queued.id)).some((event) => event.toState === "authorized")).toBe(false);
  });

  it("rejects authorization after consent or relationship revocation", async () => {
    const consentCase = await seedAthlete("auth-revoked-consent");
    const consentPrepared = await awaitProposal(consentCase, "baseline_measurement");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentError = await authorizeOperatingJob(
      db,
      {
        jobId: consentPrepared.queued.id,
        athleteId: consentCase.athlete.id,
        actorUserId: consentCase.user.id,
        expectedPlanHash: consentPrepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const consentStored = await storedJob(consentPrepared.queued.id);
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect(consentStored?.state).toBe("awaiting_authorization");
    expect(consentStored?.authorizationPlanHash).toBeNull();
    expect((await eventsFor(consentPrepared.queued.id)).some((event) => event.toState === "authorized")).toBe(
      false,
    );

    const relationshipCase = await seedAthlete("auth-revoked-relationship");
    const relationshipPrepared = await awaitProposal(relationshipCase, "baseline_measurement");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, relationshipCase.athlete.id));
    const relationshipError = await authorizeOperatingJob(
      db,
      {
        jobId: relationshipPrepared.queued.id,
        athleteId: relationshipCase.athlete.id,
        actorUserId: relationshipCase.user.id,
        expectedPlanHash: relationshipPrepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const relationshipStored = await storedJob(relationshipPrepared.queued.id);
    expect(relationshipError).toMatchObject({ code: "unauthorized_athlete" });
    expect(relationshipStored?.state).toBe("awaiting_authorization");
    expect(relationshipStored?.authorizationPlanHash).toBeNull();
    expect(
      (await eventsFor(relationshipPrepared.queued.id)).some((event) => event.toState === "authorized"),
    ).toBe(false);
  });

  it("rejects a stale client hash and a substituted proposal", async () => {
    const stale = await seedAthlete("auth-stale");
    const stalePrepared = await awaitProposal(stale, "baseline_measurement");
    const staleHash = operatingPlanHash({ ...plan, nextAction: "A different next action" });
    const staleError = await authorizeOperatingJob(
      db,
      {
        jobId: stalePrepared.queued.id,
        athleteId: stale.athlete.id,
        actorUserId: stale.user.id,
        expectedPlanHash: staleHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const staleStored = await storedJob(stalePrepared.queued.id);
    expect(staleError).toMatchObject({ code: "stale_authorization" });
    expect(staleStored?.state).toBe("awaiting_authorization");
    expect(staleStored?.authorizationPlanHash).toBeNull();

    const changedPlan = await seedAthlete("auth-changed-plan");
    const changedPrepared = await awaitProposal(changedPlan, "baseline_measurement");
    const original = changedPrepared.recorded.resultRef as { plan: typeof plan; planHash: string };
    await db
      .update(operatingJobs)
      .set({
        resultRef: {
          plan: { ...original.plan, proposedAction: "Tampered action" },
          planHash: original.planHash,
        },
      })
      .where(eq(operatingJobs.id, changedPrepared.queued.id));
    const changedError = await authorizeOperatingJob(
      db,
      {
        jobId: changedPrepared.queued.id,
        athleteId: changedPlan.athlete.id,
        actorUserId: changedPlan.user.id,
        expectedPlanHash: changedPrepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const changedStored = await storedJob(changedPrepared.queued.id);
    expect(changedError).toMatchObject({ code: "stale_authorization" });
    expect(changedStored?.authorizationPlanHash).toBeNull();
    expect(changedStored?.state).toBe("awaiting_authorization");

    const substituted = await seedAthlete("auth-substituted");
    const substitutedPrepared = await awaitProposal(substituted, "baseline_measurement");
    const replacement = { ...plan, proposedAction: "Substituted action" };
    await db
      .update(operatingJobs)
      .set({
        resultRef: { plan: replacement, planHash: operatingPlanHash(replacement) },
      })
      .where(eq(operatingJobs.id, substitutedPrepared.queued.id));
    const substitutedError = await authorizeOperatingJob(
      db,
      {
        jobId: substitutedPrepared.queued.id,
        athleteId: substituted.athlete.id,
        actorUserId: substituted.user.id,
        expectedPlanHash: substitutedPrepared.expectedPlanHash,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const substitutedStored = await storedJob(substitutedPrepared.queued.id);
    expect(substitutedError).toMatchObject({ code: "stale_authorization" });
    expect(substitutedStored?.state).toBe("awaiting_authorization");
    expect(substitutedStored?.authorizationPlanHash).toBeNull();
    expect(
      (await eventsFor(substitutedPrepared.queued.id)).some((event) => event.toState === "authorized"),
    ).toBe(false);
  });

  it("leaves authorization unset when the authorization event insert fails", async () => {
    const seeded = await seedAthlete("auth-atomic");
    const prepared = await awaitProposal(seeded, "baseline_measurement");
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2f_fail_event() RETURNS trigger AS $$
      BEGIN
        IF NEW.to_state = 'authorized' THEN
          RAISE EXCEPTION 'phase2f forced event failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2f_fail_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2f_fail_event();
    `);
    try {
      const error = await authorizeOperatingJob(
        db,
        {
          jobId: prepared.queued.id,
          athleteId: seeded.athlete.id,
          actorUserId: seeded.user.id,
          expectedPlanHash: prepared.expectedPlanHash,
        },
        enabled,
      ).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.queued.id);
      expect(error).toMatchObject({ code: "authorization_failed" });
      expect(stored?.state).toBe("awaiting_authorization");
      expect(stored?.authorizationPlanHash).toBeNull();
      expect((await eventsFor(prepared.queued.id)).some((event) => event.toState === "authorized")).toBe(false);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2f_fail_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2f_fail_event()`);
    }
  });

  it("does not authorize when the kill switch is off", async () => {
    const seeded = await seedAthlete("auth-disabled");
    const prepared = await awaitProposal(seeded, "baseline_measurement");
    const error = await authorizeOperatingJob(
      db,
      {
        jobId: prepared.queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.user.id,
        expectedPlanHash: prepared.expectedPlanHash,
      },
      { env: { OPERATING_JOBS_ENABLED: "false" } },
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "disabled" });
    expect((await storedJob(prepared.queued.id))?.state).toBe("awaiting_authorization");
  });

  it("resolves concurrent identical authorizations to one event", async () => {
    const seeded = await seedAthlete("auth-concurrent");
    const prepared = await awaitProposal(seeded, "baseline_measurement");
    const request = {
      jobId: prepared.queued.id,
      athleteId: seeded.athlete.id,
      actorUserId: seeded.user.id,
      expectedPlanHash: prepared.expectedPlanHash,
    };
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const [first, second] = await Promise.all([
        authorizeOperatingJob(left, request, enabled),
        authorizeOperatingJob(right, request, enabled),
      ]);
      const stored = await storedJob(prepared.queued.id);
      const events = await eventsFor(prepared.queued.id);
      expect(first.id).toBe(second.id);
      expect(first.authorizationPlanHash).toBe(prepared.expectedPlanHash);
      expect(second.authorizationPlanHash).toBe(prepared.expectedPlanHash);
      expect(stored?.state).toBe("authorized");
      expect(events.filter((event) => event.toState === "authorized")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("keeps the matching hash when concurrent authorization hashes differ", async () => {
    const seeded = await seedAthlete("auth-concurrent-hash");
    const prepared = await awaitProposal(seeded, "baseline_measurement");
    const otherHash = operatingPlanHash({ ...plan, summary: "A different summary" });
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const results = await Promise.all([
        authorizeOperatingJob(
          left,
          {
            jobId: prepared.queued.id,
            athleteId: seeded.athlete.id,
            actorUserId: seeded.user.id,
            expectedPlanHash: prepared.expectedPlanHash,
          },
          enabled,
        ).then(
          () => ({ ok: true as const, code: "" }),
          (caught: unknown) => ({ ok: false as const, ...rejection(caught) }),
        ),
        authorizeOperatingJob(
          right,
          {
            jobId: prepared.queued.id,
            athleteId: seeded.athlete.id,
            actorUserId: seeded.user.id,
            expectedPlanHash: otherHash,
          },
          enabled,
        ).then(
          () => ({ ok: true as const, code: "" }),
          (caught: unknown) => ({ ok: false as const, ...rejection(caught) }),
        ),
      ]);
      const stored = await storedJob(prepared.queued.id);
      const events = await eventsFor(prepared.queued.id);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(["stale_authorization", "authorization_conflict"]).toContain(
        results.find((result) => !result.ok)?.code,
      );
      expect(stored?.state).toBe("authorized");
      expect(stored?.authorizationPlanHash).toBe(prepared.expectedPlanHash);
      expect(events.filter((event) => event.toState === "authorized")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });
});
