import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  athleteUserRelationships,
  athletes,
  operatingConsents,
  operatingJobEvents,
  operatingJobs,
  users,
} from "@/db/schema";
import { createOperatingJob } from "./create";
import {
  beginOperatingPlanning,
  OperatingPlanningError,
  recordOperatingProposal,
} from "./planning";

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
    throw new Error("operating planning tests refuse non-local databases");
  }
}

describe.skipIf(!databaseUrl)("operating planning on disposable postgres", () => {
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

  async function queueJob(
    seeded: Awaited<ReturnType<typeof seedAthlete>>,
    taskType: string,
    objective: string,
  ) {
    return createOperatingJob(
      db,
      {
        athleteId: seeded.athlete.id,
        userId: seeded.user.id,
        objective,
        taskType,
        idempotencyKey: `plan-${randomUUID()}`,
        consentId: seeded.consent.id,
      },
      enabled,
    );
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
      code: error instanceof OperatingPlanningError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  it("moves a baseline job to awaiting authorization without authorizing it", async () => {
    const seeded = await seedAthlete("baseline-plan");
    const queued = await queueJob(seeded, "baseline_measurement", "Record a baseline");
    const planning = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, plan },
      enabled,
    );
    const events = await eventsFor(queued.id);
    expect(planning.state).toBe("planning");
    expect(planning.provider).toBe(providerName);
    expect(planning.heartbeatAt).toBeInstanceOf(Date);
    expect(planning.authorizationPolicy).toBe("internal_safe");
    expect(planning.reviewState).toBe("not_required");
    expect(recorded.state).toBe("awaiting_authorization");
    expect(recorded.proposalVersion).toBe(1);
    expect(recorded.authorizationPlanHash).toBeNull();
    expect(recorded.approvedProposalHash).toBeNull();
    expect(recorded.authorizationPolicy).toBe("internal_safe");
    expect(recorded.reviewState).toBe("not_required");
    expect(recorded.heartbeatAt).toBeInstanceOf(Date);
    expect(recorded.heartbeatAt!.getTime()).toBeGreaterThanOrEqual(planning.heartbeatAt!.getTime());
    expect(recorded.resultRef).toMatchObject({ plan });
    expect(typeof (recorded.resultRef as { planHash?: unknown }).planHash).toBe("string");
    expect(events.map((event) => [event.fromState, event.toState])).toEqual([
      [null, "queued"],
      ["queued", "planning"],
      ["planning", "awaiting_authorization"],
    ]);
    expect(events.some((event) => ["authorized", "running", "completed"].includes(event.toState))).toBe(
      false,
    );
  });

  it("stops human-review and unknown tasks at awaiting authorization", async () => {
    for (const taskType of ["outbound_communication", "totally_unknown_future_action"]) {
      const seeded = await seedAthlete(taskType);
      const queued = await queueJob(seeded, taskType, "Draft only");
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
      expect(recorded.state).toBe("awaiting_authorization");
      expect(recorded.authorizationPolicy).toBe("human_review_required");
      expect(recorded.reviewState).toBe("proposed");
      expect(recorded.authorizationPlanHash).toBeNull();
    }
  });

  it("replays begin and proposal without a second event", async () => {
    const seeded = await seedAthlete("replay-plan");
    const queued = await queueJob(seeded, "baseline_measurement", "Replay plan");
    const firstBegin = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const secondBegin = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const firstRecord = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, plan },
      enabled,
    );
    const secondRecord = await recordOperatingProposal(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        plan: {
          nextAction: plan.nextAction,
          proposedAction: plan.proposedAction,
          steps: [...plan.steps],
          summary: plan.summary,
        },
      },
      enabled,
    );
    const thirdBegin = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const events = await eventsFor(queued.id);
    expect(secondBegin.id).toBe(firstBegin.id);
    expect(secondBegin.state).toBe("planning");
    expect(secondBegin.updatedAt).toEqual(firstBegin.updatedAt);
    expect(secondRecord.id).toBe(firstRecord.id);
    expect(secondRecord.proposalVersion).toBe(1);
    expect(secondRecord.updatedAt).toEqual(firstRecord.updatedAt);
    expect(secondRecord.heartbeatAt).toEqual(firstRecord.heartbeatAt);
    expect(secondRecord.resultRef).toEqual(firstRecord.resultRef);
    expect(thirdBegin.state).toBe("awaiting_authorization");
    expect(thirdBegin.updatedAt).toEqual(firstRecord.updatedAt);
    expect(events).toHaveLength(3);
  });

  it("rejects a different provider or proposal without mutating the job", async () => {
    const seeded = await seedAthlete("conflict-plan");
    const queued = await queueJob(seeded, "baseline_measurement", "Conflict plan");
    const planning = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const providerError = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName: "other-planner" },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const afterProvider = await storedJob(queued.id);
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, plan },
      enabled,
    );
    const proposalError = await recordOperatingProposal(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        plan: { ...plan, proposedAction: "A different action" },
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const afterProposal = await storedJob(queued.id);
    expect(providerError).toMatchObject({ code: "provider_conflict" });
    expect(afterProvider?.provider).toBe(providerName);
    expect(afterProvider?.state).toBe("planning");
    expect(afterProvider?.updatedAt).toEqual(planning.updatedAt);
    expect(proposalError).toMatchObject({ code: "proposal_conflict" });
    expect(afterProposal?.proposalVersion).toBe(1);
    expect(afterProposal?.resultRef).toEqual(recorded.resultRef);
    expect(afterProposal?.state).toBe("awaiting_authorization");
    expect((await eventsFor(queued.id))).toHaveLength(3);
  });

  it("rejects begin when consent or the relationship is no longer active", async () => {
    const consentCase = await seedAthlete("begin-revoked-consent");
    const consentJob = await queueJob(consentCase, "baseline_measurement", "Consent closed");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentError = await beginOperatingPlanning(
      db,
      { jobId: consentJob.id, athleteId: consentCase.athlete.id, providerName },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const consentStored = await storedJob(consentJob.id);
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect(consentStored?.state).toBe("queued");
    expect(consentStored?.provider).toBeNull();
    expect((await eventsFor(consentJob.id)).map((event) => event.toState)).toEqual(["queued"]);

    const relationshipCase = await seedAthlete("begin-revoked-relationship");
    const relationshipJob = await queueJob(
      relationshipCase,
      "baseline_measurement",
      "Relationship closed",
    );
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, relationshipCase.athlete.id));
    const relationshipError = await beginOperatingPlanning(
      db,
      { jobId: relationshipJob.id, athleteId: relationshipCase.athlete.id, providerName },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const relationshipStored = await storedJob(relationshipJob.id);
    expect(relationshipError).toMatchObject({ code: "unauthorized_athlete" });
    expect(relationshipStored?.state).toBe("queued");
    expect((await eventsFor(relationshipJob.id)).map((event) => event.toState)).toEqual(["queued"]);
  });

  it("rejects a proposal when access is revoked after planning starts", async () => {
    const consentCase = await seedAthlete("proposal-revoked-consent");
    const consentJob = await queueJob(consentCase, "baseline_measurement", "Consent between");
    await beginOperatingPlanning(
      db,
      { jobId: consentJob.id, athleteId: consentCase.athlete.id, providerName },
      enabled,
    );
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentError = await recordOperatingProposal(
      db,
      { jobId: consentJob.id, athleteId: consentCase.athlete.id, plan },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const consentStored = await storedJob(consentJob.id);
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect(consentStored?.state).toBe("planning");
    expect(consentStored?.proposalVersion).toBe(0);
    expect(consentStored?.resultRef).toEqual({});
    expect((await eventsFor(consentJob.id)).map((event) => event.toState)).toEqual([
      "queued",
      "planning",
    ]);

    const relationshipCase = await seedAthlete("proposal-revoked-relationship");
    const relationshipJob = await queueJob(
      relationshipCase,
      "baseline_measurement",
      "Relationship between",
    );
    await beginOperatingPlanning(
      db,
      { jobId: relationshipJob.id, athleteId: relationshipCase.athlete.id, providerName },
      enabled,
    );
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, relationshipCase.athlete.id));
    const relationshipError = await recordOperatingProposal(
      db,
      { jobId: relationshipJob.id, athleteId: relationshipCase.athlete.id, plan },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const relationshipStored = await storedJob(relationshipJob.id);
    expect(relationshipError).toMatchObject({ code: "unauthorized_athlete" });
    expect(relationshipStored?.state).toBe("planning");
    expect(relationshipStored?.proposalVersion).toBe(0);
    expect(relationshipStored?.resultRef).toEqual({});
    expect((await eventsFor(relationshipJob.id)).map((event) => event.toState)).toEqual([
      "queued",
      "planning",
    ]);
  });

  it("does not expose a job to the wrong athlete", async () => {
    const owner = await seedAthlete("plan-owner");
    const other = await seedAthlete("plan-other");
    const queued = await queueJob(owner, "baseline_measurement", "Private objective");
    const beginError = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: other.athlete.id, providerName },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const recordError = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: other.athlete.id, plan },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(beginError).toMatchObject({ code: "not_found" });
    expect(recordError).toMatchObject({ code: "not_found" });
    expect(beginError?.message).not.toContain(queued.id);
    expect(beginError?.message).not.toContain("Private");
    expect(recordError?.message).not.toContain("Prepare a proposal");
    const stored = await storedJob(queued.id);
    expect(stored?.state).toBe("queued");
    expect((await eventsFor(queued.id))).toHaveLength(1);
  });

  it("leaves the job queued when the planning event insert fails", async () => {
    const seeded = await seedAthlete("begin-atomic");
    const queued = await queueJob(seeded, "baseline_measurement", "Atomic begin");
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2e_fail_event() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'phase2e forced event failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2e_fail_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2e_fail_event();
    `);
    try {
      const error = await beginOperatingPlanning(
        db,
        { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
        enabled,
      ).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(queued.id);
      expect(error).toMatchObject({ code: "planning_failed" });
      expect(stored?.state).toBe("queued");
      expect(stored?.provider).toBeNull();
      expect(stored?.heartbeatAt).toBeNull();
      expect((await eventsFor(queued.id)).map((event) => event.toState)).toEqual(["queued"]);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2e_fail_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2e_fail_event()`);
    }
  });

  it("leaves planning unchanged when the proposal event insert fails", async () => {
    const seeded = await seedAthlete("proposal-atomic");
    const queued = await queueJob(seeded, "baseline_measurement", "Atomic proposal");
    await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2e_fail_event() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'phase2e forced event failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2e_fail_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2e_fail_event();
    `);
    try {
      const error = await recordOperatingProposal(
        db,
        { jobId: queued.id, athleteId: seeded.athlete.id, plan },
        enabled,
      ).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(queued.id);
      expect(error).toMatchObject({ code: "planning_failed" });
      expect(stored?.state).toBe("planning");
      expect(stored?.proposalVersion).toBe(0);
      expect(stored?.resultRef).toEqual({});
      expect(stored?.authorizationPlanHash).toBeNull();
      expect((await eventsFor(queued.id)).map((event) => event.toState)).toEqual([
        "queued",
        "planning",
      ]);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2e_fail_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2e_fail_event()`);
    }
  });

  it("persists only redacted proposal text and keeps it out of events", async () => {
    const seeded = await seedAthlete("redacted-plan");
    const queued = await queueJob(seeded, "baseline_measurement", "Redacted plan");
    const secret = "sk-test-plan-secret-value";
    const summary = `UNIQUE_PLAN_SUMMARY ${secret}`;
    await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    await recordOperatingProposal(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        plan: {
          summary,
          steps: [`Step ${secret}`],
          proposedAction: `Action ${secret}`,
          nextAction: `Next ${secret}`,
          reasoning: "hidden chain of thought",
        },
      },
      enabled,
    );
    const stored = await storedJob(queued.id);
    const serializedJob = JSON.stringify(stored?.resultRef);
    const serializedEvents = JSON.stringify(await eventsFor(queued.id));
    expect(serializedJob).toContain("[redacted]");
    expect(serializedJob).not.toContain(secret);
    expect(serializedJob).not.toContain("hidden chain");
    expect(serializedEvents).not.toContain(secret);
    expect(serializedEvents).not.toContain("UNIQUE_PLAN_SUMMARY");
    expect(serializedEvents).not.toContain("hidden chain");
  });

  it("rejects a credential-shaped provider name before planning starts", async () => {
    const seeded = await seedAthlete("bad-provider");
    const queued = await queueJob(seeded, "baseline_measurement", "Bad provider");
    const secret = "sk-test-provider-secret";
    const error = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName: secret },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(queued.id);
    expect(error).toMatchObject({ code: "planning_failed" });
    expect(error?.message).not.toContain(secret);
    expect(stored?.state).toBe("queued");
    expect(stored?.provider).toBeNull();
    expect(JSON.stringify(stored)).not.toContain(secret);
  });

  it("does not plan when the kill switch is off", async () => {
    const seeded = await seedAthlete("plan-disabled");
    const queued = await queueJob(seeded, "baseline_measurement", "Disabled plan");
    const error = await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      { env: { OPERATING_JOBS_ENABLED: "false" } },
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "disabled" });
    expect((await storedJob(queued.id))?.state).toBe("queued");
    expect((await eventsFor(queued.id))).toHaveLength(1);
  });

  it("resolves concurrent identical begin calls to one planning event", async () => {
    const seeded = await seedAthlete("concurrent-begin");
    const queued = await queueJob(seeded, "baseline_measurement", "Concurrent begin");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const [first, second] = await Promise.all([
        beginOperatingPlanning(
          left,
          { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
          enabled,
        ),
        beginOperatingPlanning(
          right,
          { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
          enabled,
        ),
      ]);
      const events = await eventsFor(queued.id);
      expect(first.id).toBe(second.id);
      expect(first.state).toBe("planning");
      expect(second.state).toBe("planning");
      expect(events.filter((event) => event.toState === "planning")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("resolves concurrent identical proposals to one transition", async () => {
    const seeded = await seedAthlete("concurrent-proposal");
    const queued = await queueJob(seeded, "baseline_measurement", "Concurrent proposal");
    await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const [first, second] = await Promise.all([
        recordOperatingProposal(
          left,
          { jobId: queued.id, athleteId: seeded.athlete.id, plan },
          enabled,
        ),
        recordOperatingProposal(
          right,
          { jobId: queued.id, athleteId: seeded.athlete.id, plan },
          enabled,
        ),
      ]);
      const stored = await storedJob(queued.id);
      const events = await eventsFor(queued.id);
      expect(first.id).toBe(second.id);
      expect(first.proposalVersion).toBe(1);
      expect(second.proposalVersion).toBe(1);
      expect(first.resultRef).toEqual(second.resultRef);
      expect(stored?.state).toBe("awaiting_authorization");
      expect(events.filter((event) => event.toState === "awaiting_authorization")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("keeps one proposal when concurrent proposals differ", async () => {
    const seeded = await seedAthlete("concurrent-conflict");
    const queued = await queueJob(seeded, "baseline_measurement", "Concurrent conflict");
    await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id, providerName },
      enabled,
    );
    const otherPlan = { ...plan, proposedAction: "A different concurrent action" };
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const results = await Promise.all([
        recordOperatingProposal(
          left,
          { jobId: queued.id, athleteId: seeded.athlete.id, plan },
          enabled,
        ).then(
          () => ({ ok: true as const, code: "" }),
          (caught: unknown) => ({ ok: false as const, ...rejection(caught) }),
        ),
        recordOperatingProposal(
          right,
          { jobId: queued.id, athleteId: seeded.athlete.id, plan: otherPlan },
          enabled,
        ).then(
          () => ({ ok: true as const, code: "" }),
          (caught: unknown) => ({ ok: false as const, ...rejection(caught) }),
        ),
      ]);
      const stored = await storedJob(queued.id);
      const events = await eventsFor(queued.id);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok).map((result) => result.code)).toEqual([
        "proposal_conflict",
      ]);
      expect(stored?.state).toBe("awaiting_authorization");
      expect(stored?.proposalVersion).toBe(1);
      expect(stored?.authorizationPlanHash).toBeNull();
      const storedPlan = (stored?.resultRef as { plan?: { proposedAction?: string } }).plan;
      expect([plan.proposedAction, otherPlan.proposedAction]).toContain(storedPlan?.proposedAction);
      expect(events.filter((event) => event.toState === "awaiting_authorization")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });
});
