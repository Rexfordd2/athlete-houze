import { randomUUID } from "node:crypto";
import { eq, inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import {
  appReports,
  athleteDeliveryItems,
  athleteExternalIdentities,
  athleteSignals,
  athleteUserRelationships,
  athletes,
  evidenceReceipts,
  operatingConsents,
  operatingJobs,
  reviewEvents,
  users,
} from "@/db/schema";
import { authorizeOperatingJob } from "./authorization";
import { createOperatingJob } from "./create";
import { OperatingEvidenceError, recordOperatingEvidenceResult } from "./evidence-intake";
import { claimNextExecutableOperatingJob } from "./execution-lease";
import { beginOperatingPlanning, recordOperatingProposal } from "./planning";
import { routeAuthorizedOperatingJob } from "./review-routing";
import { invokeLeasedOperatingTool, operatingExecutionIdempotencyKey } from "./tool-dispatch";
import type { ExternalToolResult, OperatingToolAdapter } from "./types";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";
const enabled = { env: { OPERATING_JOBS_ENABLED: "true" } };
const providerName = "planner";
const workerId = "worker-a:1";
const sourceSystem = "synthetic-lab";
const sourceEnvironment = "staging" as const;
const plan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};

function assertLocalTestUrl(url: string): void {
  const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("operating evidence intake tests refuse non-local databases");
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

function completedResult(
  key: string,
  overrides: Partial<ExternalToolResult> = {},
): ExternalToolResult {
  return {
    status: "completed",
    sourceSystem,
    externalAthleteId: "ext-athlete-1",
    eventType: "measurement.recorded",
    eventId: "evt-async-1",
    idempotencyKey: key,
    occurredAt: "2026-10-03T12:00:00.000Z",
    subject: "Baseline captured",
    payload: { metric: "sprint", value: 4.5 },
    units: { sprint: "seconds" },
    ...overrides,
  };
}

describe.skipIf(!databaseUrl)("operating evidence intake on disposable postgres", () => {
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
        await db.delete(athleteExternalIdentities).where(inArray(athleteExternalIdentities.athleteId, athleteIds));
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

  async function waitingJob(label: string) {
    const owner = await seedUser(`${label}-owner`);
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
    await db.insert(athleteUserRelationships).values({
      athleteId: athlete.id,
      userId: owner.id,
      relationshipType: "athlete_self",
      status: "active",
      acceptedAt: new Date(),
    });
    const queued = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: owner.id,
        objective: `Intake ${label}`,
        taskType: "baseline_measurement",
        idempotencyKey: `intake-${randomUUID()}`,
        consentId: consent.id,
      },
      enabled,
    );
    await beginOperatingPlanning(
      db,
      { jobId: queued.id, athleteId: athlete.id, providerName },
      enabled,
    );
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: athlete.id, plan },
      enabled,
    );
    const expectedPlanHash = planHashOf(recorded.resultRef);
    await authorizeOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: athlete.id,
        actorUserId: owner.id,
        expectedPlanHash,
      },
      enabled,
    );
    await routeAuthorizedOperatingJob(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    const lease = await claimNextExecutableOperatingJob(db, { workerId }, enabled);
    expect(lease?.jobId).toBe(queued.id);
    let calls = 0;
    const adapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment,
      async invoke(input) {
        calls += 1;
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
    await invokeLeasedOperatingTool(
      db,
      { jobId: lease!.jobId, athleteId: lease!.athleteId, workerId, attempt: lease!.attempt },
      adapter,
      enabled,
    );
    return {
      owner,
      athlete,
      consent,
      jobId: queued.id,
      expectedPlanHash,
      proposalVersion: recorded.proposalVersion,
      calls: () => calls,
      key: operatingExecutionIdempotencyKey({
        jobId: queued.id,
        taskType: "baseline_measurement",
        planHash: expectedPlanHash,
        proposalVersion: recorded.proposalVersion,
      }),
    };
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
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
    const identities = await db
      .select({ id: athleteExternalIdentities.id })
      .from(athleteExternalIdentities)
      .where(eq(athleteExternalIdentities.athleteId, athleteId));
    return {
      deliveries: deliveries.length,
      signals: signals.length,
      reports: reports.length,
      identities: identities.length,
    };
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingEvidenceError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  it("rejects an adapter environment outside the allowlist before any tool call", async () => {
    const owner = await seedUser("intake-env-owner");
    const [athlete] = await db
      .insert(athletes)
      .values({ userId: owner.id, gradYear: 2028, displayName: "intake-env" })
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
    await db.insert(athleteUserRelationships).values({
      athleteId: athlete.id,
      userId: owner.id,
      relationshipType: "athlete_self",
      status: "active",
      acceptedAt: new Date(),
    });
    const queued = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: owner.id,
        objective: "Intake environment",
        taskType: "baseline_measurement",
        idempotencyKey: `intake-env-${randomUUID()}`,
        consentId: consent.id,
      },
      enabled,
    );
    await beginOperatingPlanning(db, { jobId: queued.id, athleteId: athlete.id, providerName }, enabled);
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: athlete.id, plan },
      enabled,
    );
    await authorizeOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: athlete.id,
        actorUserId: owner.id,
        expectedPlanHash: planHashOf(recorded.resultRef),
      },
      enabled,
    );
    await routeAuthorizedOperatingJob(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    const lease = await claimNextExecutableOperatingJob(db, { workerId }, enabled);
    expect(lease?.jobId).toBe(queued.id);
    let calls = 0;
    const adapter = {
      sourceSystem,
      sourceEnvironment: "qa",
      async invoke() {
        calls += 1;
        return completedResult("unused");
      },
    } as unknown as OperatingToolAdapter;
    const error = await invokeLeasedOperatingTool(
      db,
      { jobId: lease!.jobId, athleteId: lease!.athleteId, workerId, attempt: lease!.attempt },
      adapter,
      enabled,
    ).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toMatchObject({ code: "dispatch_failed" });
    expect(calls).toBe(0);
    expect((await storedJob(queued.id))?.state).toBe("running");
    expect(executionOf((await storedJob(queued.id))?.resultRef)).toBeNull();
  });

  it("keeps a synchronous completed result held and records the trusted environment", async () => {
    const owner = await seedUser("intake-sync-owner");
    const [athlete] = await db
      .insert(athletes)
      .values({ userId: owner.id, gradYear: 2028, displayName: "intake-sync" })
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
    await db.insert(athleteUserRelationships).values({
      athleteId: athlete.id,
      userId: owner.id,
      relationshipType: "athlete_self",
      status: "active",
      acceptedAt: new Date(),
    });
    const queued = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: owner.id,
        objective: "Sync intake",
        taskType: "baseline_measurement",
        idempotencyKey: `intake-sync-${randomUUID()}`,
        consentId: consent.id,
      },
      enabled,
    );
    await beginOperatingPlanning(db, { jobId: queued.id, athleteId: athlete.id, providerName }, enabled);
    const recorded = await recordOperatingProposal(
      db,
      { jobId: queued.id, athleteId: athlete.id, plan },
      enabled,
    );
    await authorizeOperatingJob(
      db,
      {
        jobId: queued.id,
        athleteId: athlete.id,
        actorUserId: owner.id,
        expectedPlanHash: planHashOf(recorded.resultRef),
      },
      enabled,
    );
    await routeAuthorizedOperatingJob(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    const lease = await claimNextExecutableOperatingJob(db, { workerId }, enabled);
    expect(lease?.jobId).toBe(queued.id);
    const outcome = await invokeLeasedOperatingTool(
      db,
      { jobId: lease!.jobId, athleteId: lease!.athleteId, workerId, attempt: lease!.attempt },
      {
        sourceSystem,
        sourceEnvironment,
        async invoke(input) {
          return completedResult(input.executionIdempotencyKey, { eventId: "evt-sync-1" });
        },
      },
      enabled,
    );
    const stored = await storedJob(queued.id);
    const receipts = await receiptsFor(queued.id);
    expect(outcome.toolStatus).toBe("completed");
    expect(stored?.state).toBe("waiting_external");
    expect(stored?.state).not.toBe("completed");
    expect(executionOf(stored?.resultRef)?.sourceSystem).toBe(sourceSystem);
    expect(executionOf(stored?.resultRef)?.sourceEnvironment).toBe(sourceEnvironment);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.verificationStatus).toBe("held");
    expect(receipts[0]?.appReportId).toBeNull();
    expect(stored?.evidenceIds).toEqual([]);
    expect(await downstream(athlete.id, queued.id)).toEqual({
      deliveries: 0,
      signals: 0,
      reports: 0,
      identities: 0,
    });
  });

  it("records one held receipt for an async completed result and replays it", async () => {
    const prepared = await waitingJob("intake-async");
    const first = await recordOperatingEvidenceResult(
      db,
      { jobId: prepared.jobId, athleteId: prepared.athlete.id, result: completedResult(prepared.key) },
      enabled,
    );
    const stored = await storedJob(prepared.jobId);
    const receipts = await receiptsFor(prepared.jobId);
    expect(first.replayed).toBe(false);
    expect(first.verificationStatus).toBe("held");
    expect(first.sourceEnvironment).toBe(sourceEnvironment);
    expect(first.receiptId).toBe(receipts[0]?.id);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.verificationStatus).toBe("held");
    expect(receipts[0]?.appReportId).toBeNull();
    expect(receipts[0]?.idempotencyKey).toBe(prepared.key);
    expect(stored?.state).toBe("waiting_external");
    expect(stored?.evidenceIds).toEqual([]);
    expect(executionOf(stored?.resultRef)?.sourceEnvironment).toBe("staging");
    expect(executionOf(stored?.resultRef)?.toolStatus).toBe("completed");
    expect(await downstream(prepared.athlete.id, prepared.jobId)).toEqual({
      deliveries: 0,
      signals: 0,
      reports: 0,
      identities: 0,
    });

    const replay = await recordOperatingEvidenceResult(
      db,
      { jobId: prepared.jobId, athleteId: prepared.athlete.id, result: completedResult(prepared.key) },
      enabled,
    );
    expect(replay.replayed).toBe(true);
    expect(replay.receiptId).toBe(first.receiptId);
    expect(await receiptsFor(prepared.jobId)).toHaveLength(1);
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
  });

  it("rejects a conflicting payload, the wrong source, the wrong key, and a tampered plan", async () => {
    const conflicted = await waitingJob("intake-conflict");
    const original = completedResult(conflicted.key);
    await recordOperatingEvidenceResult(
      db,
      { jobId: conflicted.jobId, athleteId: conflicted.athlete.id, result: original },
      enabled,
    );
    const conflict = await recordOperatingEvidenceResult(
      db,
      {
        jobId: conflicted.jobId,
        athleteId: conflicted.athlete.id,
        result: completedResult(conflicted.key, { payload: { metric: "sprint", value: 9 } }),
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const conflictReceipts = await receiptsFor(conflicted.jobId);
    expect(conflict).toMatchObject({ code: "evidence_conflict" });
    expect(conflictReceipts).toHaveLength(1);
    expect(conflictReceipts[0]?.subject).toBe("Baseline captured");

    const mismatched = await waitingJob("intake-mismatch");
    const wrongSource = await recordOperatingEvidenceResult(
      db,
      {
        jobId: mismatched.jobId,
        athleteId: mismatched.athlete.id,
        result: completedResult(mismatched.key, { sourceSystem: "other-lab" }),
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const wrongKey = await recordOperatingEvidenceResult(
      db,
      {
        jobId: mismatched.jobId,
        athleteId: mismatched.athlete.id,
        result: completedResult("op_" + "c".repeat(64)),
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(wrongSource).toMatchObject({ code: "evidence_rejected" });
    expect(wrongKey).toMatchObject({ code: "evidence_rejected" });
    expect(await receiptsFor(mismatched.jobId)).toHaveLength(0);

    const tamperedPlan = await waitingJob("intake-tamper-plan");
    const storedPlan = await storedJob(tamperedPlan.jobId);
    const resultRef = storedPlan?.resultRef as { plan: typeof plan; planHash: string; execution?: unknown };
    await db
      .update(operatingJobs)
      .set({ resultRef: { ...resultRef, plan: { ...resultRef.plan, summary: "Tampered summary" } } })
      .where(eq(operatingJobs.id, tamperedPlan.jobId));
    const planError = await recordOperatingEvidenceResult(
      db,
      { jobId: tamperedPlan.jobId, athleteId: tamperedPlan.athlete.id, result: completedResult(tamperedPlan.key) },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(planError).toMatchObject({ code: "evidence_rejected" });
    expect(planError?.message).not.toContain(plan.summary);
    expect(await receiptsFor(tamperedPlan.jobId)).toHaveLength(0);

    const tamperedAuth = await waitingJob("intake-tamper-auth");
    await db
      .update(operatingJobs)
      .set({ authorizationPlanHash: "ab".repeat(32) })
      .where(eq(operatingJobs.id, tamperedAuth.jobId));
    const authError = await recordOperatingEvidenceResult(
      db,
      { jobId: tamperedAuth.jobId, athleteId: tamperedAuth.athlete.id, result: completedResult(tamperedAuth.key) },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(authError).toMatchObject({ code: "evidence_rejected" });
    expect(await receiptsFor(tamperedAuth.jobId)).toHaveLength(0);
    expect((await storedJob(tamperedAuth.jobId))?.state).toBe("waiting_external");
  });

  it("preserves a held result after consent revocation and redacts secrets", async () => {
    const revoked = await waitingJob("intake-revoked");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, revoked.consent.id));
    const recorded = await recordOperatingEvidenceResult(
      db,
      { jobId: revoked.jobId, athleteId: revoked.athlete.id, result: completedResult(revoked.key) },
      enabled,
    );
    expect(recorded.verificationStatus).toBe("held");
    expect((await storedJob(revoked.jobId))?.state).toBe("waiting_external");
    expect(await downstream(revoked.athlete.id, revoked.jobId)).toEqual({
      deliveries: 0,
      signals: 0,
      reports: 0,
      identities: 0,
    });

    const secretJob = await waitingJob("intake-secret");
    const raw = completedResult(secretJob.key, {
      subject: "Baseline Bearer abcdefghijklmnop",
      payload: {
        note: "sk-test-abcdefghij",
        api_key: "pk_live_abcdef1234",
        metric: "sprint",
      },
      units: undefined,
    });
    const secret = await recordOperatingEvidenceResult(
      db,
      {
        jobId: secretJob.jobId,
        athleteId: secretJob.athlete.id,
        result: { ...raw, sourceEnvironment: "production" },
      },
      enabled,
    );
    const receipts = await receiptsFor(secretJob.jobId);
    const stored = await storedJob(secretJob.jobId);
    const persisted = JSON.stringify({
      ingest: receipts[0]?.ingestRef,
      subject: receipts[0]?.subject,
      result: stored?.resultRef,
    });
    expect(secret.sourceEnvironment).toBe("staging");
    expect(executionOf(stored?.resultRef)?.sourceEnvironment).toBe("staging");
    expect(persisted).not.toContain("production");
    expect(persisted).not.toContain("Bearer abc");
    expect(persisted).not.toContain("sk-test-");
    expect(persisted).not.toContain("pk_live_");
    expect(receipts[0]?.verificationStatus).toBe("held");
    expect(stored?.state).not.toBe("completed");
    expect(await downstream(secretJob.athlete.id, secretJob.jobId)).toEqual({
      deliveries: 0,
      signals: 0,
      reports: 0,
      identities: 0,
    });
  });
});
