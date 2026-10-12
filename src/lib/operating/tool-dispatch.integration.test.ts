import { randomUUID } from "node:crypto";
import { asc, eq, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  appReports,
  athleteDeliveryItems,
  athleteSignals,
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
import { claimNextExecutableOperatingJob } from "./execution-lease";
import { beginOperatingPlanning, recordOperatingProposal } from "./planning";
import { approveOperatingJob } from "./review-decision";
import { routeAuthorizedOperatingJob } from "./review-routing";
import {
  OperatingDispatchError,
  invokeLeasedOperatingTool,
  operatingExecutionIdempotencyKey,
  operatingToolResultIntegrityHash,
  validateOperatingToolResult,
} from "./tool-dispatch";
import type { ExternalToolResult, OperatingToolAdapter, OperatingToolInput } from "./types";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";
const enabled = { env: { OPERATING_JOBS_ENABLED: "true" } };
const providerName = "planner";
const workerId = "worker-a:1";
const sourceSystem = "synthetic-lab";
const plan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};

function assertLocalTestUrl(url: string): void {
  const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("operating tool dispatch tests refuse non-local databases");
  }
}

function planHashOf(value: { planHash?: unknown } | null | undefined): string {
  return typeof value?.planHash === "string" ? value.planHash : "";
}

function executionOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  const execution = (value as { execution?: unknown }).execution;
  return execution && typeof execution === "object" ? (execution as Record<string, unknown>) : null;
}

function fakeAdapter(status: "waiting" | "completed" = "waiting") {
  let calls = 0;
  const seen: OperatingToolInput[] = [];
  const adapter: OperatingToolAdapter = {
    sourceSystem,
    sourceEnvironment: "local",
    async invoke(input) {
      calls += 1;
      seen.push(input);
      const completed = status === "completed";
      return {
        status,
        sourceSystem,
        externalAthleteId: "ext-athlete-1",
        eventType: completed ? "measurement.recorded" : "measurement.pending",
        eventId: completed ? "evt-completed-1" : "evt-waiting-1",
        idempotencyKey: input.executionIdempotencyKey,
        occurredAt: "2026-10-03T12:00:00.000Z",
        subject: completed ? "Baseline captured" : "Waiting for measurement",
        payload: completed ? { metric: "sprint", value: 4.5 } : { state: "pending" },
        ...(completed ? { units: { sprint: "seconds" } } : {}),
      };
    },
  };
  return { adapter, seen, calls: () => calls };
}

describe.skipIf(!databaseUrl)("operating tool dispatch on disposable postgres", () => {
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

  async function build(label: string, taskType: string) {
    const seeded = await seedCase(label);
    const queued = await createOperatingJob(
      db,
      {
        athleteId: seeded.athlete.id,
        userId: seeded.owner.id,
        objective: `Dispatch ${taskType}`,
        taskType,
        idempotencyKey: `dispatch-${randomUUID()}`,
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
    await authorizeOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: seeded.athlete.id,
        actorUserId: seeded.owner.id,
        expectedPlanHash,
      },
      enabled,
    );
    const routed = await routeAuthorizedOperatingJob(
      db,
      { jobId: queued.id, athleteId: seeded.athlete.id },
      enabled,
    );
    if (routed.reviewState === "awaiting_review") {
      await approveOperatingJob(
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
    }
    return { ...seeded, jobId: queued.id, expectedPlanHash, proposalVersion: routed.proposalVersion };
  }

  async function claim(jobId: string) {
    const lease = await claimNextExecutableOperatingJob(db, { workerId }, enabled);
    expect(lease?.jobId).toBe(jobId);
    return lease!;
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

  async function receiptsFor(jobId: string) {
    return db.select().from(evidenceReceipts).where(eq(evidenceReceipts.jobId, jobId));
  }

  async function downstream(athleteId: string, jobId: string) {
    const deliveries = await db
      .select({ id: athleteDeliveryItems.id })
      .from(athleteDeliveryItems)
      .where(eq(athleteDeliveryItems.jobId, jobId));
    const signals = await db
      .select({ id: athleteSignals.id })
      .from(athleteSignals)
      .where(eq(athleteSignals.athleteId, athleteId));
    const reports = await db
      .select({ id: appReports.id })
      .from(appReports)
      .where(eq(appReports.athleteId, athleteId));
    return { deliveries: deliveries.length, signals: signals.length, reports: reports.length };
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingDispatchError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  function dispatchEvents(events: { detail: unknown; fromState: string | null; toState: string }[]) {
    return events.filter((event) => {
      const detail = event.detail as { event?: string } | null;
      return detail?.event === "tool_dispatch_started";
    });
  }

  function waitingEvents(events: { detail: unknown; fromState: string | null; toState: string }[]) {
    return events.filter((event) => event.fromState === "running" && event.toState === "waiting_external");
  }

  async function invoke(lease: { jobId: string; athleteId: string; attempt: number }, adapter: OperatingToolAdapter) {
    return invokeLeasedOperatingTool(
      db,
      { jobId: lease.jobId, athleteId: lease.athleteId, workerId, attempt: lease.attempt },
      adapter,
      enabled,
    );
  }

  it("dispatches an internal-safe baseline only after durable intent and stops at waiting", async () => {
    const prepared = await build("dispatch-baseline", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    const observer = postgres(databaseUrl, { max: 1 });
    let calls = 0;
    let sawIntent = false;
    const seen: OperatingToolInput[] = [];
    const adapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment: "local",
      async invoke(input) {
        calls += 1;
        seen.push(input);
        const rows = await observer<{ result_ref: { execution?: { status?: string } } }[]>`
          select result_ref from operating_jobs where id = ${input.jobId}::uuid
        `;
        sawIntent = rows[0]?.result_ref?.execution?.status === "dispatch_started";
        return {
          status: "waiting",
          sourceSystem,
          externalAthleteId: "ext-athlete-1",
          eventType: "measurement.pending",
          eventId: "evt-waiting-1",
          idempotencyKey: input.executionIdempotencyKey,
          occurredAt: "2026-10-03T12:00:00.000Z",
          subject: "Waiting for measurement",
          payload: { state: "pending" },
        };
      },
    };
    try {
      const outcome = await invoke(lease, adapter);
      const stored = await storedJob(prepared.jobId);
      const events = await eventsFor(prepared.jobId);
      const started = dispatchEvents(events);
      const waiting = waitingEvents(events);
      const execution = executionOf(stored?.resultRef);
      expect(sawIntent).toBe(true);
      expect(calls).toBe(1);
      expect(seen[0]?.proposal).toEqual(plan);
      expect(seen[0]?.taskType).toBe("baseline_measurement");
      expect(seen[0]?.executionIdempotencyKey).toBe(
        operatingExecutionIdempotencyKey({
          jobId: prepared.jobId,
          taskType: "baseline_measurement",
          planHash: prepared.expectedPlanHash,
          proposalVersion: prepared.proposalVersion,
        }),
      );
      expect(seen[0]).not.toHaveProperty("inputRef");
      expect(outcome).toMatchObject({
        state: "waiting_external",
        toolStatus: "waiting",
        attempt: 1,
        replayed: false,
        receiptId: null,
      });
      expect(stored?.state).toBe("waiting_external");
      expect(stored?.lockedBy).toBeNull();
      expect(stored?.attemptCount).toBe(1);
      expect(stored?.evidenceIds).toEqual([]);
      expect(execution?.status).toBe("waiting_external");
      expect(execution?.sourceEnvironment).toBe("local");
      expect(execution?.idempotencyKey).toBe(seen[0]?.executionIdempotencyKey);
      expect(JSON.stringify(execution)).not.toContain(plan.summary);
      expect(planHashOf(stored?.resultRef)).toBe(prepared.expectedPlanHash);
      expect(started).toHaveLength(1);
      expect(waiting).toHaveLength(1);
      expect(waiting[0]?.detail).toMatchObject({
        sourceSystem,
        eventId: "evt-waiting-1",
        executionIdempotencyKey: seen[0]?.executionIdempotencyKey,
        toolStatus: "waiting",
        attempt: 1,
      });
      expect(await receiptsFor(prepared.jobId)).toHaveLength(0);
      expect(await downstream(prepared.athlete.id, prepared.jobId)).toEqual({
        deliveries: 0,
        signals: 0,
        reports: 0,
      });

      const replay = await invoke(lease, adapter);
      expect(calls).toBe(1);
      expect(replay.replayed).toBe(true);
      expect(replay.state).toBe("waiting_external");
      expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
      expect(await receiptsFor(prepared.jobId)).toHaveLength(0);
    } finally {
      await observer.end();
    }
  });

  it("dispatches approved sensitive and unknown tasks through a fake waiting tool", async () => {
    for (const taskType of ["outbound_communication", "totally_unknown_future_action"]) {
      const prepared = await build(`dispatch-${taskType}`, taskType);
      const lease = await claim(prepared.jobId);
      const tool = fakeAdapter("waiting");
      const outcome = await invoke(lease, tool.adapter);
      const stored = await storedJob(prepared.jobId);
      expect(tool.calls()).toBe(1);
      expect(tool.seen[0]?.taskType).toBe(taskType);
      expect(tool.seen[0]?.proposal).toEqual(plan);
      expect(outcome.toolStatus).toBe("waiting");
      expect(stored?.state).toBe("waiting_external");
      expect(stored?.lockedBy).toBeNull();
      expect(stored?.attemptCount).toBe(1);
      expect(await receiptsFor(prepared.jobId)).toHaveLength(0);
      expect((await downstream(prepared.athlete.id, prepared.jobId)).deliveries).toBe(0);
      expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    }
  });

  it("does not call the tool when consent or ownership is revoked before dispatch", async () => {
    const consentCase = await build("dispatch-revoke-consent", "baseline_measurement");
    const consentLease = await claim(consentCase.jobId);
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentCase.consent.id));
    const consentTool = fakeAdapter();
    const consentError = await invoke(consentLease, consentTool.adapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(consentError).toMatchObject({ code: "lease_lost" });
    expect(consentTool.calls()).toBe(0);
    expect(executionOf((await storedJob(consentCase.jobId))?.resultRef)).toBeNull();
    expect(dispatchEvents(await eventsFor(consentCase.jobId))).toHaveLength(0);

    const ownerCase = await build("dispatch-revoke-owner", "baseline_measurement");
    const ownerLease = await claim(ownerCase.jobId);
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.userId, ownerCase.owner.id));
    const ownerTool = fakeAdapter();
    const ownerError = await invoke(ownerLease, ownerTool.adapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(ownerError).toMatchObject({ code: "lease_lost" });
    expect(ownerTool.calls()).toBe(0);
    expect(executionOf((await storedJob(ownerCase.jobId))?.resultRef)).toBeNull();
  });

  it("does not call the tool after authorization or review tamper", async () => {
    const cases = [
      async () => {
        const prepared = await build("dispatch-tamper-plan", "baseline_measurement");
        const lease = await claim(prepared.jobId);
        const stored = await storedJob(prepared.jobId);
        const resultRef = stored?.resultRef as { plan: typeof plan; planHash: string };
        await db
          .update(operatingJobs)
          .set({ resultRef: { ...resultRef, plan: { ...resultRef.plan, summary: "Tampered summary" } } })
          .where(eq(operatingJobs.id, prepared.jobId));
        return lease;
      },
      async () => {
        const prepared = await build("dispatch-tamper-hash", "baseline_measurement");
        const lease = await claim(prepared.jobId);
        const stored = await storedJob(prepared.jobId);
        const resultRef = stored?.resultRef as { plan: typeof plan; planHash: string };
        await db
          .update(operatingJobs)
          .set({ resultRef: { ...resultRef, planHash: "ab".repeat(32) } })
          .where(eq(operatingJobs.id, prepared.jobId));
        return lease;
      },
      async () => {
        const prepared = await build("dispatch-tamper-auth", "baseline_measurement");
        const lease = await claim(prepared.jobId);
        await db
          .update(operatingJobs)
          .set({ authorizationPlanHash: "cd".repeat(32) })
          .where(eq(operatingJobs.id, prepared.jobId));
        return lease;
      },
      async () => {
        const prepared = await build("dispatch-tamper-approval", "outbound_communication");
        const lease = await claim(prepared.jobId);
        await db
          .update(operatingJobs)
          .set({ approvedProposalHash: "ef".repeat(32) })
          .where(eq(operatingJobs.id, prepared.jobId));
        return lease;
      },
      async () => {
        const prepared = await build("dispatch-tamper-submitted", "nil_commercial");
        const lease = await claim(prepared.jobId);
        await db
          .update(reviewEvents)
          .set({ metadata: { planHash: "11".repeat(32), proposalVersion: 1 } })
          .where(eq(reviewEvents.entityId, prepared.jobId));
        return lease;
      },
      async () => {
        const prepared = await build("dispatch-tamper-approved", "external_share");
        const lease = await claim(prepared.jobId);
        await db
          .update(reviewEvents)
          .set({ metadata: { planHash: prepared.expectedPlanHash, proposalVersion: 1, approvedProposalHash: "22".repeat(32) } })
          .where(eq(reviewEvents.entityId, prepared.jobId));
        return lease;
      },
    ];
    for (const arrange of cases) {
      const lease = await arrange();
      const tool = fakeAdapter();
      const error = await invoke(lease, tool.adapter).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      expect(error?.code === "lease_lost" || error?.code === "dispatch_conflict").toBe(true);
      expect(tool.calls()).toBe(0);
      expect(executionOf((await storedJob(lease.jobId))?.resultRef)).toBeNull();
      expect(error?.message).not.toContain(plan.summary);
    }
  });

  it("does not call the tool for a wrong worker or a wrong attempt", async () => {
    const prepared = await build("dispatch-fence", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    const wrongWorkerTool = fakeAdapter();
    const wrongWorker = await invokeLeasedOperatingTool(
      db,
      { jobId: lease.jobId, athleteId: lease.athleteId, workerId: "other-worker", attempt: lease.attempt },
      wrongWorkerTool.adapter,
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const wrongAttemptTool = fakeAdapter();
    const wrongAttempt = await invokeLeasedOperatingTool(
      db,
      { jobId: lease.jobId, athleteId: lease.athleteId, workerId, attempt: lease.attempt + 1 },
      wrongAttemptTool.adapter,
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(wrongWorker).toMatchObject({ code: "lease_lost" });
    expect(wrongAttempt).toMatchObject({ code: "lease_lost" });
    expect(wrongWorkerTool.calls()).toBe(0);
    expect(wrongAttemptTool.calls()).toBe(0);
    expect(executionOf((await storedJob(prepared.jobId))?.resultRef)).toBeNull();
    expect((await storedJob(prepared.jobId))?.lockedBy).toBe(workerId);
  });

  it("lets only one caller invoke the adapter for the same active lease", async () => {
    const prepared = await build("dispatch-concurrent", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    let calls = 0;
    const adapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment: "local",
      async invoke(input) {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 40));
        return {
          status: "waiting",
          sourceSystem,
          externalAthleteId: "ext-athlete-1",
          eventType: "measurement.pending",
          eventId: "evt-concurrent-1",
          idempotencyKey: input.executionIdempotencyKey,
          occurredAt: "2026-10-03T12:00:00.000Z",
          subject: "Waiting for measurement",
          payload: { state: "pending" },
        };
      },
    };
    const left = postgres(databaseUrl, { max: 1 });
    const right = postgres(databaseUrl, { max: 1 });
    try {
      const results = await Promise.allSettled([
        invokeLeasedOperatingTool(
          drizzle(left, { schema }),
          { jobId: lease.jobId, athleteId: lease.athleteId, workerId, attempt: lease.attempt },
          adapter,
          enabled,
        ),
        invokeLeasedOperatingTool(
          drizzle(right, { schema }),
          { jobId: lease.jobId, athleteId: lease.athleteId, workerId, attempt: lease.attempt },
          adapter,
          enabled,
        ),
      ]);
      const fulfilled = results.filter((result) => result.status === "fulfilled");
      const rejected = results.filter((result) => result.status === "rejected");
      expect(calls).toBe(1);
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ code: "dispatch_in_progress" });
      expect(dispatchEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
      expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    } finally {
      await left.end();
      await right.end();
    }
  });

  it("does not call the tool when the dispatch-intent event insert fails", async () => {
    const prepared = await build("dispatch-intent-fail", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2j_fail_dispatch_event()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.from_state = 'running'
          AND NEW.to_state = 'running'
          AND NEW.detail->>'event' = 'tool_dispatch_started' THEN
          RAISE EXCEPTION 'phase2j dispatch event failed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2j_fail_dispatch_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2j_fail_dispatch_event()
    `);
    const tool = fakeAdapter();
    try {
      const error = await invoke(lease, tool.adapter).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.jobId);
      expect(error).toMatchObject({ code: "dispatch_failed" });
      expect(tool.calls()).toBe(0);
      expect(executionOf(stored?.resultRef)).toBeNull();
      expect(stored?.state).toBe("running");
      expect(stored?.lockedBy).toBe(workerId);
      expect(stored?.attemptCount).toBe(1);
      expect(dispatchEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2j_fail_dispatch_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2j_fail_dispatch_event()`);
    }
  });

  it("keeps the running lease when waiting finalization fails after the tool ran", async () => {
    const prepared = await build("dispatch-waiting-fail", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2j_fail_waiting_event()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.to_state = 'waiting_external' THEN
          RAISE EXCEPTION 'phase2j waiting event failed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2j_fail_waiting_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2j_fail_waiting_event()
    `);
    const tool = fakeAdapter("waiting");
    try {
      const error = await invoke(lease, tool.adapter).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.jobId);
      const execution = executionOf(stored?.resultRef);
      expect(error).toMatchObject({ code: "dispatch_failed" });
      expect(tool.calls()).toBe(1);
      expect(stored?.state).toBe("running");
      expect(stored?.lockedBy).toBe(workerId);
      expect(stored?.attemptCount).toBe(1);
      expect(execution?.status).toBe("dispatch_started");
      expect(execution?.idempotencyKey).toBe(
        operatingExecutionIdempotencyKey({
          jobId: prepared.jobId,
          taskType: "baseline_measurement",
          planHash: prepared.expectedPlanHash,
          proposalVersion: prepared.proposalVersion,
        }),
      );
      expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
      expect(await receiptsFor(prepared.jobId)).toHaveLength(0);
      const again = await invoke(lease, tool.adapter).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      expect(again).toMatchObject({ code: "dispatch_in_progress" });
      expect(tool.calls()).toBe(1);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2j_fail_waiting_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2j_fail_waiting_event()`);
    }
  });

  it("holds a synchronous completed result without verifying or completing the job", async () => {
    const prepared = await build("dispatch-completed", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    const beforeIds = (await storedJob(prepared.jobId))?.evidenceIds;
    const tool = fakeAdapter("completed");
    const outcome = await invoke(lease, tool.adapter);
    const stored = await storedJob(prepared.jobId);
    const receipts = await receiptsFor(prepared.jobId);
    const validated = validateOperatingToolResult(
      {
        status: "completed",
        sourceSystem,
        externalAthleteId: "ext-athlete-1",
        eventType: "measurement.recorded",
        eventId: "evt-completed-1",
        idempotencyKey: outcome.executionIdempotencyKey,
        occurredAt: "2026-10-03T12:00:00.000Z",
        subject: "Baseline captured",
        payload: { metric: "sprint", value: 4.5 },
        units: { sprint: "seconds" },
      },
      { executionIdempotencyKey: outcome.executionIdempotencyKey, sourceSystem },
    );
    expect(tool.calls()).toBe(1);
    expect(outcome.toolStatus).toBe("completed");
    expect(outcome.receiptId).toBe(receipts[0]?.id);
    expect(stored?.state).toBe("waiting_external");
    expect(stored?.state).not.toBe("completed");
    expect(stored?.lockedBy).toBeNull();
    expect(stored?.evidenceIds).toEqual(beforeIds);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({
      verificationStatus: "held",
      appReportId: null,
      status: "completed",
      sourceSystem,
      idempotencyKey: outcome.executionIdempotencyKey,
      integrityHash: validated ? operatingToolResultIntegrityHash(validated) : "",
    });
    expect(executionOf(stored?.resultRef)?.sourceEnvironment).toBe("local");
    expect(await downstream(prepared.athlete.id, prepared.jobId)).toEqual({
      deliveries: 0,
      signals: 0,
      reports: 0,
    });
    expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(1);

    const replay = await invoke(lease, tool.adapter);
    expect(tool.calls()).toBe(1);
    expect(replay.replayed).toBe(true);
    expect(replay.receiptId).toBe(receipts[0]?.id);
    expect(await receiptsFor(prepared.jobId)).toHaveLength(1);
    expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
  });

  it("stores only the redacted completed result", async () => {
    const prepared = await build("dispatch-secrets", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    const adapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment: "local",
      async invoke(input) {
        const secretResult: ExternalToolResult = {
          status: "completed",
          sourceSystem,
          externalAthleteId: "ext-athlete-1",
          eventType: "measurement.recorded",
          eventId: "evt-secret-1",
          idempotencyKey: input.executionIdempotencyKey,
          occurredAt: "2026-10-03T12:00:00.000Z",
          subject: "Baseline Bearer abcdefghijklmnop",
          payload: {
            note: "sk-test-abcdefghij",
            api_key: "pk_live_abcdef1234",
            metric: "sprint",
          },
        };
        return secretResult;
      },
    };
    const outcome = await invoke(lease, adapter);
    const stored = await storedJob(prepared.jobId);
    const receipts = await receiptsFor(prepared.jobId);
    const events = await eventsFor(prepared.jobId);
    const persisted = JSON.stringify({
      ingest: receipts[0]?.ingestRef,
      subject: receipts[0]?.subject,
      result: stored?.resultRef,
      detail: events.map((event) => event.detail),
    });
    const validated = validateOperatingToolResult(
      {
        status: "completed",
        sourceSystem,
        externalAthleteId: "ext-athlete-1",
        eventType: "measurement.recorded",
        eventId: "evt-secret-1",
        idempotencyKey: outcome.executionIdempotencyKey,
        occurredAt: "2026-10-03T12:00:00.000Z",
        subject: "Baseline Bearer abcdefghijklmnop",
        payload: {
          note: "sk-test-abcdefghij",
          api_key: "pk_live_abcdef1234",
          metric: "sprint",
        },
      },
      { executionIdempotencyKey: outcome.executionIdempotencyKey, sourceSystem },
    );
    expect(persisted).not.toContain("Bearer abc");
    expect(persisted).not.toContain("sk-test-");
    expect(persisted).not.toContain("pk_live_");
    expect(receipts[0]?.integrityHash).toBe(validated ? operatingToolResultIntegrityHash(validated) : "");
    expect(receipts[0]?.verificationStatus).toBe("held");
    expect(stored?.evidenceIds).toEqual([]);
  });

  it("rolls back a completed receipt when waiting finalization fails", async () => {
    const prepared = await build("dispatch-completed-fail", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2j_fail_completed_event()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.to_state = 'waiting_external' THEN
          RAISE EXCEPTION 'phase2j completed event failed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2j_fail_completed_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2j_fail_completed_event()
    `);
    const tool = fakeAdapter("completed");
    try {
      const error = await invoke(lease, tool.adapter).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.jobId);
      expect(error).toMatchObject({ code: "dispatch_failed" });
      expect(tool.calls()).toBe(1);
      expect(stored?.state).toBe("running");
      expect(stored?.lockedBy).toBe(workerId);
      expect(executionOf(stored?.resultRef)?.status).toBe("dispatch_started");
      expect(await receiptsFor(prepared.jobId)).toHaveLength(0);
      expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2j_fail_completed_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2j_fail_completed_event()`);
    }
  });

  it("keeps the lease and redacts a thrown tool error without a same-attempt retry", async () => {
    const prepared = await build("dispatch-throw", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    let calls = 0;
    const adapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment: "local",
      async invoke() {
        calls += 1;
        throw new Error("Bearer abcdefghijklmnop failed");
      },
    };
    const error = await invoke(lease, adapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.jobId);
    const execution = executionOf(stored?.resultRef);
    expect(error).toMatchObject({ code: "tool_dispatch_error" });
    expect(error?.message).not.toContain("Bearer");
    expect(calls).toBe(1);
    expect(stored?.state).toBe("running");
    expect(stored?.lockedBy).toBe(workerId);
    expect(stored?.attemptCount).toBe(1);
    expect(execution?.status).toBe("dispatch_error");
    expect(execution?.errorCode).toBe("tool_dispatch_error");
    expect(JSON.stringify(execution)).not.toContain("Bearer abc");
    expect(JSON.stringify(execution)).toContain("[redacted]");
    expect(await receiptsFor(prepared.jobId)).toHaveLength(0);
    expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    const again = await invoke(lease, adapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(again).toMatchObject({ code: "dispatch_blocked" });
    expect(calls).toBe(1);
  });

  it("keeps the lease when the tool result is invalid and does not retry that attempt", async () => {
    const prepared = await build("dispatch-invalid", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    let calls = 0;
    const adapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment: "local",
      async invoke() {
        calls += 1;
        return {
          status: "completed",
          sourceSystem: "other-lab",
          externalAthleteId: "ext-athlete-1",
          eventType: "measurement.recorded",
          eventId: "evt-invalid-1",
          idempotencyKey: "op_" + "d".repeat(64),
          occurredAt: "not-a-timestamp",
          subject: "Baseline captured",
          payload: { metric: "sprint" },
        };
      },
    };
    const error = await invoke(lease, adapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.jobId);
    const execution = executionOf(stored?.resultRef);
    expect(error).toMatchObject({ code: "protocol_error" });
    expect(calls).toBe(1);
    expect(stored?.state).toBe("running");
    expect(stored?.lockedBy).toBe(workerId);
    expect(execution?.status).toBe("protocol_error");
    expect(JSON.stringify(stored?.resultRef)).not.toContain("other-lab");
    expect(JSON.stringify(stored?.resultRef)).not.toContain("evt-invalid-1");
    expect(await receiptsFor(prepared.jobId)).toHaveLength(0);
    expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    const again = await invoke(lease, adapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(again).toMatchObject({ code: "dispatch_blocked" });
    expect(calls).toBe(1);
  });

  it("does not overwrite a conflicting completed receipt", async () => {
    const prepared = await build("dispatch-conflict", "baseline_measurement");
    const lease = await claim(prepared.jobId);
    const key = operatingExecutionIdempotencyKey({
      jobId: prepared.jobId,
      taskType: "baseline_measurement",
      planHash: prepared.expectedPlanHash,
      proposalVersion: prepared.proposalVersion,
    });
    await db.insert(evidenceReceipts).values({
      jobId: prepared.jobId,
      athleteId: prepared.athlete.id,
      sourceSystem,
      taskType: "baseline_measurement",
      status: "completed",
      occurredAt: new Date("2026-10-03T12:00:00.000Z"),
      receivedAt: new Date(),
      subject: "Earlier receipt",
      integrityHash: "e".repeat(64),
      verificationStatus: "held",
      idempotencyKey: key,
      consentId: prepared.consent.id,
    });
    const tool = fakeAdapter("completed");
    const error = await invoke(lease, tool.adapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const receipts = await receiptsFor(prepared.jobId);
    const stored = await storedJob(prepared.jobId);
    expect(error).toMatchObject({ code: "tool_result_conflict" });
    expect(tool.calls()).toBe(1);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.integrityHash).toBe("e".repeat(64));
    expect(receipts[0]?.subject).toBe("Earlier receipt");
    expect(stored?.state).toBe("running");
    expect(stored?.lockedBy).toBe(workerId);
    expect(waitingEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
  });

  it("records an in-flight result after consent is revoked and does not rediscover a stolen lease", async () => {
    const consentCase = await build("dispatch-inflight-consent", "baseline_measurement");
    const consentLease = await claim(consentCase.jobId);
    let consentCalls = 0;
    const consentAdapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment: "local",
      async invoke(input) {
        consentCalls += 1;
        await db
          .update(operatingConsents)
          .set({ status: "revoked", revokedAt: new Date() })
          .where(eq(operatingConsents.id, consentCase.consent.id));
        return {
          status: "waiting",
          sourceSystem,
          externalAthleteId: "ext-athlete-1",
          eventType: "measurement.pending",
          eventId: "evt-inflight-1",
          idempotencyKey: input.executionIdempotencyKey,
          occurredAt: "2026-10-03T12:00:00.000Z",
          subject: "Waiting for measurement",
          payload: { state: "pending" },
        };
      },
    };
    const recorded = await invoke(consentLease, consentAdapter);
    expect(consentCalls).toBe(1);
    expect(recorded.state).toBe("waiting_external");
    expect((await storedJob(consentCase.jobId))?.state).toBe("waiting_external");
    const replay = await invoke(consentLease, consentAdapter);
    expect(consentCalls).toBe(1);
    expect(replay.replayed).toBe(true);

    const stolen = await build("dispatch-stolen", "baseline_measurement");
    const stolenLease = await claim(stolen.jobId);
    let stolenCalls = 0;
    const stolenAdapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment: "local",
      async invoke(input) {
        stolenCalls += 1;
        await db
          .update(operatingJobs)
          .set({ lockedBy: "intruder" })
          .where(eq(operatingJobs.id, stolen.jobId));
        return {
          status: "waiting",
          sourceSystem,
          externalAthleteId: "ext-athlete-1",
          eventType: "measurement.pending",
          eventId: "evt-stolen-1",
          idempotencyKey: input.executionIdempotencyKey,
          occurredAt: "2026-10-03T12:00:00.000Z",
          subject: "Waiting for measurement",
          payload: { state: "pending" },
        };
      },
    };
    const stolenError = await invoke(stolenLease, stolenAdapter).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(stolenError).toMatchObject({ code: "lease_lost" });
    expect(stolenCalls).toBe(1);
    expect((await storedJob(stolen.jobId))?.state).toBe("running");
    expect((await storedJob(stolen.jobId))?.lockedBy).toBe("intruder");
    expect(executionOf((await storedJob(stolen.jobId))?.resultRef)?.status).toBe("dispatch_started");
    expect(waitingEvents(await eventsFor(stolen.jobId))).toHaveLength(0);
  });
});
