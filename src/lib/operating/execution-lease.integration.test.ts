import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
import {
  OperatingLeaseError,
  claimNextExecutableOperatingJob,
  renewOperatingJobLease,
} from "./execution-lease";
import { beginOperatingPlanning, operatingPlanHash, recordOperatingProposal } from "./planning";
import { approveOperatingJob, rejectOperatingJob } from "./review-decision";
import { routeAuthorizedOperatingJob } from "./review-routing";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";
const enabled = { env: { OPERATING_JOBS_ENABLED: "true" } };
const providerName = "planner";
const workerId = "worker-a:1";
const plan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};

function assertLocalTestUrl(url: string): void {
  const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("operating execution lease tests refuse non-local databases");
  }
}

function planHashOf(value: { planHash?: unknown } | null | undefined): string {
  return typeof value?.planHash === "string" ? value.planHash : "";
}

describe.skipIf(!databaseUrl)("operating execution leases on disposable postgres", () => {
  const sqlClient = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sqlClient, { schema });
  const createdUserIds: string[] = [];

  beforeAll(() => {
    assertLocalTestUrl(databaseUrl);
  });

  beforeEach(async () => {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      const lease = await claimNextExecutableOperatingJob(db, { workerId: "drain-worker" }, enabled);
      if (!lease) return;
    }
    throw new Error("eligible operating jobs did not drain");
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

  async function seedUser(label: string, role: "athlete" | "admin" = "athlete") {
    const [user] = await db
      .insert(users)
      .values({
        email: `${label}-${randomUUID()}@example.invalid`,
        fullName: label,
        role,
      })
      .returning();
    createdUserIds.push(user.id);
    return user;
  }

  async function seedCase(label: string) {
    const owner = await seedUser(`${label}-owner`);
    const reviewer = await seedUser(`${label}-reviewer`, "admin");
    const [athlete] = await db
      .insert(athletes)
      .values({ userId: owner.id, gradYear: 2028, displayName: label })
      .returning();
    const [consent] = await db
      .insert(operatingConsents)
      .values({
        athleteId: athlete.id,
        userId: owner.id,
        scope: "operating_jobs",
        status: "active",
        grantedAt: new Date(),
      })
      .returning();
    await db.insert(athleteUserRelationships).values([
      {
        athleteId: athlete.id,
        userId: owner.id,
        relationshipType: "athlete_self",
        status: "active",
        acceptedAt: new Date(),
      },
      {
        athleteId: athlete.id,
        userId: reviewer.id,
        relationshipType: "authorized_operator",
        status: "active",
        acceptedAt: new Date(),
      },
    ]);
    return { owner, reviewer, athlete, consent };
  }

  async function build(
    label: string,
    taskType: string,
    stage: "queued" | "planned" | "authorized" | "routed" | "approved",
  ) {
    const seeded = await seedCase(label);
    const queued = await createOperatingJob(
      db,
      {
        athleteId: seeded.athlete.id,
        userId: seeded.owner.id,
        objective: `Lease ${taskType}`,
        taskType,
        idempotencyKey: `lease-${randomUUID()}`,
        consentId: seeded.consent.id,
      },
      enabled,
    );
    if (stage === "queued") return { ...seeded, job: queued, expectedPlanHash: "" };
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
    if (stage === "planned") return { ...seeded, job: recorded, expectedPlanHash };
    const authorized = await authorizeOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.owner.id,
        expectedPlanHash,
      },
      enabled,
    );
    if (stage === "authorized") return { ...seeded, job: authorized, expectedPlanHash };
    const routed = await routeAuthorizedOperatingJob(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    if (stage === "routed") return { ...seeded, job: routed, expectedPlanHash };
    const approved = await approveOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        reviewerUserId: seeded.reviewer.id,
        expectedPlanHash,
        expectedProposalVersion: routed.proposalVersion,
      },
      enabled,
    );
    return { ...seeded, job: approved, expectedPlanHash };
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
  }

  async function eventsFor(jobId: string) {
    return db
      .select()
      .from(operatingJobEvents)
      .where(eq(operatingJobEvents.jobId, jobId))
      .orderBy(asc(operatingJobEvents.createdAt), asc(operatingJobEvents.id));
  }

  async function sideEffects(jobId: string) {
    const evidence = await db
      .select({ id: evidenceReceipts.id })
      .from(evidenceReceipts)
      .where(eq(evidenceReceipts.jobId, jobId));
    const deliveries = await db
      .select({ id: athleteDeliveryItems.id })
      .from(athleteDeliveryItems)
      .where(eq(athleteDeliveryItems.jobId, jobId));
    return { evidence: evidence.length, deliveries: deliveries.length };
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingLeaseError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  async function claim() {
    return claimNextExecutableOperatingJob(db, { workerId }, enabled);
  }

  async function databaseNow(): Promise<Date> {
    const rows = await sqlClient<{ now: Date }[]>`select now() as now`;
    const value = rows[0]?.now;
    if (!value) throw new Error("database clock was not readable");
    return new Date(value);
  }

  it("claims an authorized internal-safe job without a review record or a tool call", async () => {
    const prepared = await build("lease-baseline", "baseline_measurement", "routed");
    const lease = await claim();
    const stored = await storedJob(prepared.job.id);
    const running = (await eventsFor(prepared.job.id)).filter((event) => event.toState === "running");
    expect(lease).toMatchObject({
      jobId: prepared.job.id,
      athleteId: prepared.athlete.id,
      workerId,
      attempt: 1,
      planHash: prepared.expectedPlanHash,
      proposalVersion: 1,
    });
    expect(stored?.state).toBe("running");
    expect(stored?.attemptCount).toBe(1);
    expect(stored?.lockedBy).toBe(workerId);
    expect(stored?.heartbeatAt).toEqual(lease?.claimedAt);
    expect(stored?.reviewState).toBe("not_required");
    expect(stored?.approvedProposalHash).toBeNull();
    expect(running).toHaveLength(1);
    expect(running[0]?.fromState).toBe("authorized");
    expect(Object.keys(running[0]?.detail ?? {}).sort()).toEqual(["attempt", "workerId"]);
    expect(running[0]?.detail).toEqual({ workerId, attempt: 1 });
    expect(JSON.stringify(running[0]?.detail)).not.toContain(plan.summary);
    expect(await sideEffects(prepared.job.id)).toEqual({ evidence: 0, deliveries: 0 });
    expect(await claim()).toBeNull();
    expect((await storedJob(prepared.job.id))?.attemptCount).toBe(1);
  });

  it("claims approved sensitive and unknown work and ignores a revoked reviewer", async () => {
    const sensitive = await build("lease-outbound", "outbound_communication", "approved");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.userId, sensitive.reviewer.id));
    const sensitiveLease = await claim();
    expect(sensitiveLease?.jobId).toBe(sensitive.job.id);
    expect((await storedJob(sensitive.job.id))?.state).toBe("running");
    expect(await sideEffects(sensitive.job.id)).toEqual({ evidence: 0, deliveries: 0 });

    const unknown = await build("lease-unknown", "totally_unknown_future_action", "approved");
    const unknownLease = await claim();
    expect(unknownLease?.jobId).toBe(unknown.job.id);
    expect(unknownLease?.attempt).toBe(1);
    expect((await storedJob(unknown.job.id))?.state).toBe("running");
  });

  it("does not claim queued, unapproved, cancelled, retrying, locked, or exhausted jobs", async () => {
    const queued = await build("lease-queued", "baseline_measurement", "queued");
    const planned = await build("lease-planned", "baseline_measurement", "planned");
    const pending = await build("lease-pending", "outbound_communication", "authorized");
    const reviewing = await build("lease-reviewing", "outbound_communication", "routed");
    const cancelled = await build("lease-cancelled", "compliance_action", "routed");
    await rejectOperatingJob(
      db,
      {
        jobId: cancelled.job.id,
        athleteId: cancelled.athlete.id,
        reviewerUserId: cancelled.reviewer.id,
        expectedPlanHash: cancelled.expectedPlanHash,
        expectedProposalVersion: 1,
        reason: "Declined",
      },
      enabled,
    );
    const retrying = await build("lease-retry", "baseline_measurement", "routed");
    await db
      .update(operatingJobs)
      .set({ state: "retry_scheduled" })
      .where(eq(operatingJobs.id, retrying.job.id));
    const locked = await build("lease-locked", "baseline_measurement", "routed");
    await db
      .update(operatingJobs)
      .set({ lockedBy: "already-held" })
      .where(eq(operatingJobs.id, locked.job.id));
    const exhausted = await build("lease-exhausted", "baseline_measurement", "routed");
    const exhaustedRow = await storedJob(exhausted.job.id);
    await db
      .update(operatingJobs)
      .set({ attemptCount: exhaustedRow?.maxAttempts ?? 3 })
      .where(eq(operatingJobs.id, exhausted.job.id));

    expect(await claim()).toBeNull();
    for (const [prepared, state] of [
      [queued, "queued"],
      [planned, "awaiting_authorization"],
      [pending, "authorized"],
      [reviewing, "awaiting_review"],
      [cancelled, "cancelled"],
      [retrying, "retry_scheduled"],
      [locked, "authorized"],
      [exhausted, "authorized"],
    ] as const) {
      const stored = await storedJob(prepared.job.id);
      expect(stored?.state).toBe(state);
      expect(stored?.attemptCount).toBe(prepared.job.id === exhausted.job.id ? exhaustedRow?.maxAttempts : 0);
      expect((await eventsFor(prepared.job.id)).some((event) => event.toState === "running")).toBe(false);
    }
    expect((await storedJob(locked.job.id))?.lockedBy).toBe("already-held");
    expect((await storedJob(exhausted.job.id))?.state).not.toBe("failed");
  });

  it("does not claim when consent, ownership, or current policy blocks execution", async () => {
    const consentCase = await build("lease-consent", "baseline_measurement", "routed");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const ownerCase = await build("lease-owner", "outbound_communication", "approved");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.userId, ownerCase.owner.id));
    const tightened = await build("lease-tightened", "outbound_communication", "authorized");
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "internal_safe" })
      .where(eq(operatingJobs.id, tightened.job.id));
    const stricterBaseline = await build("lease-stricter", "baseline_measurement", "routed");
    await db
      .update(operatingJobs)
      .set({ authorizationPolicy: "human_review_required" })
      .where(eq(operatingJobs.id, stricterBaseline.job.id));

    expect(await claim()).toBeNull();
    for (const prepared of [consentCase, ownerCase, tightened, stricterBaseline]) {
      const stored = await storedJob(prepared.job.id);
      expect(stored?.state).not.toBe("running");
      expect(stored?.attemptCount).toBe(0);
      expect(stored?.lockedBy).toBeNull();
    }
  });

  it("skips an older ineligible authorized job and claims the newer eligible job", async () => {
    const older = await build("lease-older", "outbound_communication", "approved");
    await db
      .update(operatingJobs)
      .set({
        createdAt: new Date("2020-01-01T00:00:00.000Z"),
        resultRef: {
          ...(older.job.resultRef as object),
          planHash: operatingPlanHash({ ...plan, summary: "Tampered" }),
        },
      })
      .where(eq(operatingJobs.id, older.job.id));
    const newer = await build("lease-newer", "baseline_measurement", "routed");
    const lease = await claim();
    expect(lease?.jobId).toBe(newer.job.id);
    const untouched = await storedJob(older.job.id);
    expect(untouched?.state).toBe("authorized");
    expect(untouched?.attemptCount).toBe(0);
    expect(untouched?.lockedBy).toBeNull();
    expect((await eventsFor(older.job.id)).some((event) => event.toState === "running")).toBe(false);
  });

  it("rejects tampered plans, approval hashes, and missing review audit", async () => {
    const labels = [
      "plan-body",
      "plan-hash",
      "authorization-hash",
      "proposal-version",
      "approval-hash",
      "approved-meta-hash",
      "approved-meta-version",
      "approved-meta-approval",
      "missing-submitted",
      "missing-approved",
    ] as const;
    for (const label of labels) {
      const prepared = await build(`lease-tamper-${label}`, "external_share", "approved");
      const original = prepared.job.resultRef as { plan: typeof plan; planHash: string };
      if (label === "plan-body") {
        await db
          .update(operatingJobs)
          .set({
            resultRef: {
              plan: { ...original.plan, proposedAction: "Tampered action" },
              planHash: original.planHash,
            },
          })
          .where(eq(operatingJobs.id, prepared.job.id));
      } else if (label === "plan-hash") {
        await db
          .update(operatingJobs)
          .set({
            resultRef: { plan: original.plan, planHash: operatingPlanHash({ ...plan, summary: "Other" }) },
          })
          .where(eq(operatingJobs.id, prepared.job.id));
      } else if (label === "authorization-hash") {
        await db
          .update(operatingJobs)
          .set({ authorizationPlanHash: operatingPlanHash({ ...plan, summary: "Other hash" }) })
          .where(eq(operatingJobs.id, prepared.job.id));
      } else if (label === "proposal-version") {
        await db.update(operatingJobs).set({ proposalVersion: 2 }).where(eq(operatingJobs.id, prepared.job.id));
      } else if (label === "approval-hash") {
        await db
          .update(operatingJobs)
          .set({ approvedProposalHash: operatingPlanHash({ ...plan, summary: "Approval" }) })
          .where(eq(operatingJobs.id, prepared.job.id));
      } else if (label === "missing-submitted" || label === "missing-approved") {
        await db
          .delete(reviewEvents)
          .where(
            and(
              eq(reviewEvents.entityId, prepared.job.id),
              eq(reviewEvents.eventType, label === "missing-submitted" ? "submitted" : "approved"),
            ),
          );
      } else {
        const [approved] = await db
          .select()
          .from(reviewEvents)
          .where(and(eq(reviewEvents.entityId, prepared.job.id), eq(reviewEvents.eventType, "approved")));
        const metadata = { ...(approved?.metadata ?? {}) };
        if (label === "approved-meta-hash") metadata.planHash = "f".repeat(64);
        if (label === "approved-meta-version") metadata.proposalVersion = 9;
        if (label === "approved-meta-approval") metadata.approvedProposalHash = "a".repeat(64);
        await db.update(reviewEvents).set({ metadata }).where(eq(reviewEvents.id, approved!.id));
      }
      expect(await claim()).toBeNull();
      const stored = await storedJob(prepared.job.id);
      expect(stored?.state).toBe("authorized");
      expect(stored?.attemptCount).toBe(0);
      expect(stored?.lockedBy).toBeNull();
      expect((await eventsFor(prepared.job.id)).some((event) => event.toState === "running")).toBe(false);
    }
  });

  it("rolls back a claim when the running event insert fails", async () => {
    const prepared = await build("lease-atomic", "baseline_measurement", "routed");
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2i_fail_running_event() RETURNS trigger AS $$
      BEGIN
        IF NEW.to_state = 'running' THEN
          RAISE EXCEPTION 'phase2i forced running event failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2i_fail_running_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2i_fail_running_event()
    `);
    try {
      const error = await claim().then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.job.id);
      expect(error).toMatchObject({ code: "claim_failed" });
      expect(error?.message).not.toContain(plan.summary);
      expect(stored?.state).toBe("authorized");
      expect(stored?.attemptCount).toBe(0);
      expect(stored?.lockedBy).toBeNull();
      expect(stored?.heartbeatAt).toEqual(prepared.job.heartbeatAt);
      expect((await eventsFor(prepared.job.id)).some((event) => event.toState === "running")).toBe(false);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2i_fail_running_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2i_fail_running_event()`);
    }
  });

  it("renews a fenced lease without a lifecycle event and stops after revocation or tamper", async () => {
    const prepared = await build("lease-heartbeat", "baseline_measurement", "routed");
    const beforeClaim = await databaseNow();
    const lease = await claim();
    const afterClaim = await databaseNow();
    expect(lease).not.toBeNull();
    expect(lease!.claimedAt.getTime()).toBeGreaterThanOrEqual(beforeClaim.getTime());
    expect(lease!.claimedAt.getTime()).toBeLessThanOrEqual(afterClaim.getTime());
    const beforeRenew = await databaseNow();
    const renewed = await renewOperatingJobLease(
      db,
      {
        jobId: lease!.jobId,
        athleteId: lease!.athleteId,
        workerId,
        attempt: lease!.attempt,
      },
      enabled,
    );
    const again = await renewOperatingJobLease(
      db,
      {
        jobId: lease!.jobId,
        athleteId: lease!.athleteId,
        workerId,
        attempt: lease!.attempt,
      },
      enabled,
    );
    const afterRenew = await databaseNow();
    const stored = await storedJob(prepared.job.id);
    expect(renewed.attempt).toBe(1);
    expect(again.attempt).toBe(1);
    expect(stored?.attemptCount).toBe(1);
    expect(stored?.state).toBe("running");
    expect(stored?.heartbeatAt).toEqual(again.claimedAt);
    expect(renewed.claimedAt.getTime()).toBeGreaterThanOrEqual(lease!.claimedAt.getTime());
    expect(renewed.claimedAt.getTime()).toBeGreaterThanOrEqual(beforeRenew.getTime());
    expect(again.claimedAt.getTime()).toBeGreaterThanOrEqual(renewed.claimedAt.getTime());
    expect(again.claimedAt.getTime()).toBeLessThanOrEqual(afterRenew.getTime());
    expect((await eventsFor(prepared.job.id)).filter((event) => event.toState === "running")).toHaveLength(1);

    const wrongWorker = await renewOperatingJobLease(
      db,
      { jobId: lease!.jobId, athleteId: lease!.athleteId, workerId: "other-worker", attempt: 1 },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const wrongAttempt = await renewOperatingJobLease(
      db,
      { jobId: lease!.jobId, athleteId: lease!.athleteId, workerId, attempt: 2 },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(wrongWorker).toMatchObject({ code: "lease_lost" });
    expect(wrongAttempt).toMatchObject({ code: "lease_lost" });
    expect((await storedJob(prepared.job.id))?.heartbeatAt).toEqual(again.claimedAt);

    const consentCase = await build("lease-heartbeat-consent", "outbound_communication", "approved");
    const consentLease = await claim();
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentError = await renewOperatingJobLease(
      db,
      {
        jobId: consentLease!.jobId,
        athleteId: consentLease!.athleteId,
        workerId,
        attempt: consentLease!.attempt,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(consentError).toMatchObject({ code: "lease_lost" });
    expect((await storedJob(consentCase.job.id))?.heartbeatAt).toEqual(consentLease?.claimedAt);
    expect((await storedJob(consentCase.job.id))?.state).toBe("running");

    const ownerCase = await build("lease-heartbeat-owner", "baseline_measurement", "routed");
    const ownerLease = await claim();
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.userId, ownerCase.owner.id));
    const ownerError = await renewOperatingJobLease(
      db,
      {
        jobId: ownerLease!.jobId,
        athleteId: ownerLease!.athleteId,
        workerId,
        attempt: ownerLease!.attempt,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(ownerError).toMatchObject({ code: "lease_lost" });
    expect((await storedJob(ownerCase.job.id))?.heartbeatAt).toEqual(ownerLease?.claimedAt);

    const tampered = await build("lease-heartbeat-tamper", "nil_commercial", "approved");
    const tamperedLease = await claim();
    await db
      .update(operatingJobs)
      .set({ authorizationPlanHash: operatingPlanHash({ ...plan, summary: "After claim" }) })
      .where(eq(operatingJobs.id, tampered.job.id));
    const tamperError = await renewOperatingJobLease(
      db,
      {
        jobId: tamperedLease!.jobId,
        athleteId: tamperedLease!.athleteId,
        workerId,
        attempt: tamperedLease!.attempt,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(tamperError).toMatchObject({ code: "lease_lost" });
    expect(tamperError?.message).not.toContain(plan.summary);
    expect((await storedJob(tampered.job.id))?.heartbeatAt).toEqual(tamperedLease?.claimedAt);
    expect((await eventsFor(tampered.job.id)).filter((event) => event.toState === "running")).toHaveLength(1);
  });

  it("does not regress heartbeat_at when a caller supplies an earlier timestamp", async () => {
    const prepared = await build("lease-clock", "baseline_measurement", "routed");
    const lease = await claim();
    expect(lease?.jobId).toBe(prepared.job.id);
    const renewed = await renewOperatingJobLease(
      db,
      {
        jobId: lease!.jobId,
        athleteId: lease!.athleteId,
        workerId,
        attempt: lease!.attempt,
      },
      enabled,
    );
    const backdated = {
      jobId: lease!.jobId,
      athleteId: lease!.athleteId,
      workerId,
      attempt: lease!.attempt,
      now: new Date("2000-01-01T00:00:00.000Z"),
    };
    const afterBackdate = await renewOperatingJobLease(db, backdated, enabled);
    const stored = await storedJob(prepared.job.id);
    expect(afterBackdate.claimedAt.getTime()).toBeGreaterThanOrEqual(renewed.claimedAt.getTime());
    expect(stored?.heartbeatAt?.getTime()).toBeGreaterThanOrEqual(renewed.claimedAt.getTime());
    expect(stored?.heartbeatAt?.toISOString()).not.toBe("2000-01-01T00:00:00.000Z");
    expect(stored?.lockedBy).toBe(workerId);
    expect(stored?.attemptCount).toBe(1);
  });

  it("rejects a disabled kill switch and a credential-shaped worker without claiming", async () => {
    const prepared = await build("lease-guards", "baseline_measurement", "routed");
    const disabled = await claimNextExecutableOperatingJob(db, { workerId }, {
      env: { OPERATING_JOBS_ENABLED: "false" },
    }).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const invalid = await claimNextExecutableOperatingJob(db, { workerId: "sk-test-abcdefghij" }, enabled).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(disabled).toMatchObject({ code: "disabled" });
    expect(invalid).toMatchObject({ code: "invalid_worker" });
    expect((await storedJob(prepared.job.id))?.state).toBe("authorized");
    expect((await storedJob(prepared.job.id))?.lockedBy).toBeNull();
  });

  it("gives one job to one of two workers", async () => {
    const prepared = await build("lease-one-job", "baseline_measurement", "routed");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    try {
      const [first, second] = await Promise.all([
        claimNextExecutableOperatingJob(drizzle(leftClient, { schema }), { workerId: "worker-left" }, enabled),
        claimNextExecutableOperatingJob(drizzle(rightClient, { schema }), { workerId: "worker-right" }, enabled),
      ]);
      const leases = [first, second].filter((lease) => lease !== null);
      const stored = await storedJob(prepared.job.id);
      expect(leases).toHaveLength(1);
      expect(leases[0]?.jobId).toBe(prepared.job.id);
      expect(leases[0]?.attempt).toBe(1);
      expect(stored?.state).toBe("running");
      expect(stored?.attemptCount).toBe(1);
      expect([ "worker-left", "worker-right" ]).toContain(stored?.lockedBy);
      expect((await eventsFor(prepared.job.id)).filter((event) => event.toState === "running")).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("lets two workers claim two different jobs", async () => {
    const firstJob = await build("lease-two-a", "baseline_measurement", "routed");
    const secondJob = await build("lease-two-b", "public_publish", "approved");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    try {
      const [first, second] = await Promise.all([
        claimNextExecutableOperatingJob(drizzle(leftClient, { schema }), { workerId: "worker-left" }, enabled),
        claimNextExecutableOperatingJob(drizzle(rightClient, { schema }), { workerId: "worker-right" }, enabled),
      ]);
      const ids = [first?.jobId, second?.jobId].sort();
      expect(ids).toEqual([firstJob.job.id, secondJob.job.id].sort());
      expect(new Set(ids).size).toBe(2);
      expect((await storedJob(firstJob.job.id))?.state).toBe("running");
      expect((await storedJob(secondJob.job.id))?.state).toBe("running");
      expect((await storedJob(firstJob.job.id))?.attemptCount).toBe(1);
      expect((await storedJob(secondJob.job.id))?.attemptCount).toBe(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });
});
