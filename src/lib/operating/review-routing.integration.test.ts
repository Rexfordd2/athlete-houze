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
  reviewEvents,
  users,
} from "@/db/schema";
import { authorizeOperatingJob } from "./authorization";
import { createOperatingJob } from "./create";
import { beginOperatingPlanning, operatingPlanHash, recordOperatingProposal } from "./planning";
import { approveOperatingJob } from "./review-decision";
import { OperatingRoutingError, routeAuthorizedOperatingJob } from "./review-routing";
import { HUMAN_REVIEW_TASK_TYPES } from "./types";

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
    throw new Error("operating review routing tests refuse non-local databases");
  }
}

function planHashOf(value: { planHash?: unknown } | null | undefined): string {
  return typeof value?.planHash === "string" ? value.planHash : "";
}

describe.skipIf(!databaseUrl)("operating review routing on disposable postgres", () => {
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
      if (athleteIds.length > 0) {
        await db.delete(reviewEvents).where(inArray(reviewEvents.athleteId, athleteIds));
      }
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

  async function seedAthlete(label: string) {
    const [user] = await db
      .insert(users)
      .values({
        email: `${label}-${randomUUID()}@example.invalid`,
        fullName: label,
        role: "athlete",
      })
      .returning();
    createdUserIds.push(user.id);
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

  async function authorizeJob(
    seeded: Awaited<ReturnType<typeof seedAthlete>>,
    taskType: string,
  ) {
    const queued = await createOperatingJob(
      db,
      {
        athleteId: seeded.athlete.id,
        userId: seeded.user.id,
        objective: `Route ${taskType}`,
        taskType,
        idempotencyKey: `route-${randomUUID()}`,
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
    const expectedPlanHash = planHashOf(recorded.resultRef);
    const authorized = await authorizeOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.user.id,
        expectedPlanHash,
      },
      enabled,
    );
    return { queued, authorized, expectedPlanHash };
  }

  async function eventsFor(jobId: string) {
    return db
      .select()
      .from(operatingJobEvents)
      .where(eq(operatingJobEvents.jobId, jobId))
      .orderBy(asc(operatingJobEvents.createdAt), asc(operatingJobEvents.id));
  }

  async function reviewsFor(jobId: string) {
    return db
      .select()
      .from(reviewEvents)
      .where(and(eq(reviewEvents.entityType, "operating_job"), eq(reviewEvents.entityId, jobId)));
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingRoutingError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  it("keeps an internal-safe baseline job authorized without a review submission", async () => {
    const seeded = await seedAthlete("route-baseline");
    const prepared = await authorizeJob(seeded, "baseline_measurement");
    const routed = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    const events = await eventsFor(prepared.queued.id);
    const reviews = await reviewsFor(prepared.queued.id);
    const evidence = await db
      .select({ id: evidenceReceipts.id })
      .from(evidenceReceipts)
      .where(eq(evidenceReceipts.jobId, prepared.queued.id));
    const deliveries = await db
      .select({ id: athleteDeliveryItems.id })
      .from(athleteDeliveryItems)
      .where(eq(athleteDeliveryItems.jobId, prepared.queued.id));
    expect(routed.state).toBe("authorized");
    expect(routed.reviewState).toBe("not_required");
    expect(routed.authorizationPolicy).toBe("internal_safe");
    expect(routed.authorizationPlanHash).toBe(prepared.expectedPlanHash);
    expect(routed.approvedProposalHash).toBeNull();
    expect(routed.attemptCount).toBe(0);
    expect(routed.lockedBy).toBeNull();
    expect(routed.updatedAt).toEqual(prepared.authorized.updatedAt);
    expect(reviews).toHaveLength(0);
    expect(evidence).toHaveLength(0);
    expect(deliveries).toHaveLength(0);
    expect(events.map((event) => [event.fromState, event.toState])).toEqual([
      [null, "queued"],
      ["queued", "planning"],
      ["planning", "awaiting_authorization"],
      ["awaiting_authorization", "authorized"],
    ]);
  });

  it("routes every sensitive and unknown task into durable review", async () => {
    for (const taskType of [...HUMAN_REVIEW_TASK_TYPES, "totally_unknown_future_action"]) {
      const seeded = await seedAthlete(`route-${taskType}`);
      const prepared = await authorizeJob(seeded, taskType);
      const routed = await routeAuthorizedOperatingJob(
        db,
        { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
        enabled,
      );
      const events = await eventsFor(prepared.queued.id);
      const reviews = await reviewsFor(prepared.queued.id);
      expect(routed.state).toBe("awaiting_review");
      expect(routed.reviewState).toBe("awaiting_review");
      expect(routed.authorizationPolicy).toBe("human_review_required");
      expect(routed.approvedProposalHash).toBeNull();
      expect(routed.authorizationPlanHash).toBe(prepared.expectedPlanHash);
      expect(routed.proposalVersion).toBe(1);
      expect(routed.attemptCount).toBe(0);
      expect(routed.lockedBy).toBeNull();
      expect(routed.resultRef).toEqual(prepared.authorized.resultRef);
      expect(events.map((event) => event.toState)).toEqual([
        "queued",
        "planning",
        "awaiting_authorization",
        "authorized",
        "awaiting_review",
      ]);
      const transition = events.find((event) => event.toState === "awaiting_review");
      expect(transition?.fromState).toBe("authorized");
      expect(Object.keys(transition?.detail ?? {}).sort()).toEqual([
        "planHash",
        "proposalVersion",
        "reason",
      ]);
      expect(transition?.detail).toMatchObject({
        reason: "human_review_required",
        planHash: prepared.expectedPlanHash,
        proposalVersion: 1,
      });
      expect(JSON.stringify(transition?.detail)).not.toContain(plan.summary);
      expect(reviews).toHaveLength(1);
      expect(reviews[0]?.eventType).toBe("submitted");
      expect(reviews[0]?.reviewerId).toBeNull();
      expect(reviews[0]?.reviewerLabel).toBeNull();
      expect(reviews[0]?.reason).toBe("human_review_required");
      expect(reviews[0]?.athleteId).toBe(seeded.athlete.id);
      expect(Object.keys(reviews[0]?.metadata ?? {}).sort()).toEqual([
        "correlationId",
        "planHash",
        "proposalVersion",
        "taskType",
      ]);
      expect(reviews[0]?.metadata).toMatchObject({
        taskType,
        planHash: prepared.expectedPlanHash,
        proposalVersion: 1,
      });
      expect(JSON.stringify(reviews[0]?.metadata)).not.toContain(plan.summary);
      expect(JSON.stringify(reviews[0]?.metadata)).not.toContain(`Route ${taskType}`);
      const evidence = await db
        .select({ id: evidenceReceipts.id })
        .from(evidenceReceipts)
        .where(eq(evidenceReceipts.jobId, prepared.queued.id));
      const deliveries = await db
        .select({ id: athleteDeliveryItems.id })
        .from(athleteDeliveryItems)
        .where(eq(athleteDeliveryItems.jobId, prepared.queued.id));
      expect(evidence).toHaveLength(0);
      expect(deliveries).toHaveLength(0);
    }
  });

  it("does not let a tampered stored policy skip or force the wrong gate", async () => {
    const unknown = await seedAthlete("route-tampered-unknown");
    const unknownJob = await authorizeJob(unknown, "totally_unknown_future_action");
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "internal_safe" })
      .where(eq(operatingJobs.id, unknownJob.queued.id));
    const unknownRouted = await routeAuthorizedOperatingJob(
      db,
      { jobId: unknownJob.queued.id, athleteId: unknown.athlete.id },
      enabled,
    );
    expect(unknownRouted.state).toBe("awaiting_review");
    expect(await reviewsFor(unknownJob.queued.id)).toHaveLength(1);

    const baseline = await seedAthlete("route-stricter-baseline");
    const baselineJob = await authorizeJob(baseline, "baseline_measurement");
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "human_review_required" })
      .where(eq(operatingJobs.id, baselineJob.queued.id));
    const baselineRouted = await routeAuthorizedOperatingJob(
      db,
      { jobId: baselineJob.queued.id, athleteId: baseline.athlete.id },
      enabled,
    );
    expect(baselineRouted.state).toBe("awaiting_review");
    expect(baselineRouted.reviewState).toBe("awaiting_review");
    expect(await reviewsFor(baselineJob.queued.id)).toHaveLength(1);
  });

  it("replays a sensitive route without a second review submission", async () => {
    const seeded = await seedAthlete("route-replay");
    const prepared = await authorizeJob(seeded, "outbound_communication");
    const first = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    const second = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    expect(second.id).toBe(first.id);
    expect(second.state).toBe("awaiting_review");
    expect(second.updatedAt).toEqual(first.updatedAt);
    expect(second.authorizationPlanHash).toBe(first.authorizationPlanHash);
    expect((await eventsFor(prepared.queued.id)).filter((event) => event.toState === "awaiting_review")).toHaveLength(1);
    expect(await reviewsFor(prepared.queued.id)).toHaveLength(1);
  });

  it("rejects the first route after consent or relationship revocation and leaves the job authorized", async () => {
    const consentCase = await seedAthlete("route-first-consent");
    const consentJob = await authorizeJob(consentCase, "compliance_action");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentError = await routeAuthorizedOperatingJob(
      db,
      { jobId: consentJob.queued.id, athleteId: consentCase.athlete.id },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const consentStored = await storedJob(consentJob.queued.id);
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect(consentStored?.state).toBe("authorized");
    expect(consentStored?.reviewState).toBe("proposed");
    expect(await reviewsFor(consentJob.queued.id)).toHaveLength(0);

    const relationshipCase = await seedAthlete("route-first-relationship");
    const relationshipJob = await authorizeJob(relationshipCase, "external_share");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, relationshipCase.athlete.id));
    const relationshipError = await routeAuthorizedOperatingJob(
      db,
      { jobId: relationshipJob.queued.id, athleteId: relationshipCase.athlete.id },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const relationshipStored = await storedJob(relationshipJob.queued.id);
    expect(relationshipError).toMatchObject({ code: "unauthorized_athlete" });
    expect(relationshipStored?.state).toBe("authorized");
    expect(relationshipStored?.reviewState).toBe("proposed");
    expect(await reviewsFor(relationshipJob.queued.id)).toHaveLength(0);
  });

  it("rejects replay after consent or relationship revocation", async () => {
    const consentCase = await seedAthlete("route-replay-consent");
    const consentJob = await authorizeJob(consentCase, "outbound_communication");
    await routeAuthorizedOperatingJob(
      db,
      { jobId: consentJob.queued.id, athleteId: consentCase.athlete.id },
      enabled,
    );
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentError = await routeAuthorizedOperatingJob(
      db,
      { jobId: consentJob.queued.id, athleteId: consentCase.athlete.id },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect(consentError?.message).not.toContain(plan.summary);
    expect(await reviewsFor(consentJob.queued.id)).toHaveLength(1);

    const relationshipCase = await seedAthlete("route-replay-relationship");
    const relationshipJob = await authorizeJob(relationshipCase, "outbound_communication");
    await routeAuthorizedOperatingJob(
      db,
      { jobId: relationshipJob.queued.id, athleteId: relationshipCase.athlete.id },
      enabled,
    );
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, relationshipCase.athlete.id));
    const relationshipError = await routeAuthorizedOperatingJob(
      db,
      { jobId: relationshipJob.queued.id, athleteId: relationshipCase.athlete.id },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(relationshipError).toMatchObject({ code: "unauthorized_athlete" });
    expect(relationshipError?.message).not.toContain(plan.summary);
    expect(
      (await eventsFor(relationshipJob.queued.id)).filter((event) => event.toState === "awaiting_review"),
    ).toHaveLength(1);
  });

  it("does not expose or mutate a job for the wrong athlete", async () => {
    const owner = await seedAthlete("route-owner");
    const other = await seedAthlete("route-other");
    const prepared = await authorizeJob(owner, "outbound_communication");
    const error = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: other.athlete.id },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.queued.id);
    expect(error).toMatchObject({ code: "not_found" });
    expect(error?.message).not.toContain(plan.summary);
    expect(stored?.state).toBe("authorized");
    expect(stored?.reviewState).toBe("proposed");
    expect(await reviewsFor(prepared.queued.id)).toHaveLength(0);
  });

  it("rejects routing when the authorized plan no longer matches", async () => {
    const cases = [
      "plan-body",
      "plan-hash",
      "authorization-hash",
      "substituted-plan",
    ] as const;
    for (const label of cases) {
      const seeded = await seedAthlete(`route-tamper-${label}`);
      const prepared = await authorizeJob(seeded, "outbound_communication");
      const original = prepared.authorized.resultRef as {
        plan: typeof plan;
        planHash: string;
      };
      if (label === "plan-body") {
        await db
          .update(operatingJobs)
          .set({
            resultRef: {
              plan: { ...original.plan, proposedAction: "Tampered action" },
              planHash: original.planHash,
            },
          })
          .where(eq(operatingJobs.id, prepared.queued.id));
      } else if (label === "plan-hash") {
        await db
          .update(operatingJobs)
          .set({
            resultRef: { plan: original.plan, planHash: operatingPlanHash({ ...plan, summary: "Other" }) },
          })
          .where(eq(operatingJobs.id, prepared.queued.id));
      } else if (label === "authorization-hash") {
        await db
          .update(operatingJobs)
          .set({ authorizationPlanHash: operatingPlanHash({ ...plan, summary: "Other hash" }) })
          .where(eq(operatingJobs.id, prepared.queued.id));
      } else {
        const replacement = { ...plan, proposedAction: "Substituted action" };
        await db
          .update(operatingJobs)
          .set({
            resultRef: { plan: replacement, planHash: operatingPlanHash(replacement) },
          })
          .where(eq(operatingJobs.id, prepared.queued.id));
      }
      const error = await routeAuthorizedOperatingJob(
        db,
        { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
        enabled,
      ).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.queued.id);
      expect(error?.code === "stale_authorization" || error?.code === "invalid_plan").toBe(true);
      expect(stored?.state).toBe("authorized");
      expect(stored?.reviewState).toBe("proposed");
      expect(await reviewsFor(prepared.queued.id)).toHaveLength(0);
      expect((await eventsFor(prepared.queued.id)).some((event) => event.toState === "awaiting_review")).toBe(
        false,
      );
    }
  });

  it("rolls back routing when the operating review event insert fails", async () => {
    const seeded = await seedAthlete("route-fail-operating-event");
    const prepared = await authorizeJob(seeded, "outbound_communication");
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2g_fail_job_event() RETURNS trigger AS $$
      BEGIN
        IF NEW.to_state = 'awaiting_review' THEN
          RAISE EXCEPTION 'phase2g forced operating event failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2g_fail_job_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2g_fail_job_event();
    `);
    try {
      const error = await routeAuthorizedOperatingJob(
        db,
        { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
        enabled,
      ).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.queued.id);
      expect(error).toMatchObject({ code: "routing_failed" });
      expect(stored?.state).toBe("authorized");
      expect(stored?.reviewState).toBe("proposed");
      expect(await reviewsFor(prepared.queued.id)).toHaveLength(0);
      expect((await eventsFor(prepared.queued.id)).some((event) => event.toState === "awaiting_review")).toBe(
        false,
      );
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2g_fail_job_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2g_fail_job_event()`);
    }
  });

  it("rolls back routing when the review submission insert fails", async () => {
    const seeded = await seedAthlete("route-fail-review-event");
    const prepared = await authorizeJob(seeded, "outbound_communication");
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2g_fail_review_event() RETURNS trigger AS $$
      BEGIN
        IF NEW.entity_type = 'operating_job' AND NEW.event_type = 'submitted' THEN
          RAISE EXCEPTION 'phase2g forced review event failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2g_fail_review_event
      BEFORE INSERT ON review_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2g_fail_review_event();
    `);
    try {
      const error = await routeAuthorizedOperatingJob(
        db,
        { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
        enabled,
      ).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.queued.id);
      expect(error).toMatchObject({ code: "routing_failed" });
      expect(stored?.state).toBe("authorized");
      expect(stored?.reviewState).toBe("proposed");
      expect(await reviewsFor(prepared.queued.id)).toHaveLength(0);
      expect((await eventsFor(prepared.queued.id)).some((event) => event.toState === "awaiting_review")).toBe(
        false,
      );
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2g_fail_review_event ON review_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2g_fail_review_event()`);
    }
  });

  it("does not route when the kill switch is off", async () => {
    const seeded = await seedAthlete("route-disabled");
    const prepared = await authorizeJob(seeded, "outbound_communication");
    const error = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
      { env: { OPERATING_JOBS_ENABLED: "false" } },
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "disabled" });
    expect((await storedJob(prepared.queued.id))?.state).toBe("authorized");
    expect(await reviewsFor(prepared.queued.id)).toHaveLength(0);
  });

  it("resolves concurrent sensitive routes to one review submission", async () => {
    const seeded = await seedAthlete("route-concurrent");
    const prepared = await authorizeJob(seeded, "nil_commercial");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const [first, second] = await Promise.all([
        routeAuthorizedOperatingJob(
          left,
          { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
          enabled,
        ),
        routeAuthorizedOperatingJob(
          right,
          { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
          enabled,
        ),
      ]);
      const stored = await storedJob(prepared.queued.id);
      expect(first.id).toBe(second.id);
      expect(first.state).toBe("awaiting_review");
      expect(second.reviewState).toBe("awaiting_review");
      expect(stored?.state).toBe("awaiting_review");
      expect(
        (await eventsFor(prepared.queued.id)).filter((event) => event.toState === "awaiting_review"),
      ).toHaveLength(1);
      expect(await reviewsFor(prepared.queued.id)).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("returns an approved sensitive job without opening another review", async () => {
    const seeded = await seedAthlete("route-approved");
    const [reviewer] = await db
      .insert(users)
      .values({
        email: `route-reviewer-${randomUUID()}@example.invalid`,
        fullName: "Reviewer",
        role: "admin",
      })
      .returning();
    createdUserIds.push(reviewer.id);
    await db.insert(athleteUserRelationships).values({
      athleteId: seeded.athlete.id,
      userId: reviewer.id,
      relationshipType: "authorized_operator",
      status: "active",
      acceptedAt: new Date(),
    });
    const prepared = await authorizeJob(seeded, "outbound_communication");
    await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    const approved = await approveOperatingJob(
      db,
      {
        jobId: prepared.queued.id,
        athleteId: seeded.athlete.id,
        reviewerUserId: reviewer.id,
        expectedPlanHash: prepared.expectedPlanHash,
        expectedProposalVersion: 1,
      },
      enabled,
    );
    const routed = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    const reviews = await reviewsFor(prepared.queued.id);
    expect(approved.approvedProposalHash).toBeTruthy();
    expect(routed.state).toBe("authorized");
    expect(routed.reviewState).toBe("approved");
    expect(routed.approvedProposalHash).toBe(approved.approvedProposalHash);
    expect(routed.updatedAt).toEqual(approved.updatedAt);
    expect(reviews.filter((review) => review.eventType === "submitted")).toHaveLength(1);
    expect(reviews.filter((review) => review.eventType === "approved")).toHaveLength(1);
    expect(
      (await eventsFor(prepared.queued.id)).filter((event) => event.toState === "awaiting_review"),
    ).toHaveLength(1);

    await db
      .update(operatingJobs)
      .set({ approvedProposalHash: operatingPlanHash({ ...plan, summary: "Other approval" }) })
      .where(eq(operatingJobs.id, prepared.queued.id));
    const error = await routeAuthorizedOperatingJob(
      db,
      { jobId: prepared.queued.id, athleteId: seeded.athlete.id },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.queued.id);
    expect(error).toMatchObject({ code: "stale_review" });
    expect(stored?.state).toBe("authorized");
    expect(stored?.reviewState).toBe("approved");
    expect((await reviewsFor(prepared.queued.id)).filter((review) => review.eventType === "submitted")).toHaveLength(
      1,
    );
  });
});
