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
  athleteGraphEvidence,
  athleteObservations,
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
import { OperatingEvidenceError, recordOperatingEvidenceResult } from "./evidence-intake";
import {
  OperatingEvidenceVerificationError,
  attestHeldOperatingEvidence,
} from "./evidence-verification";
import { claimNextExecutableOperatingJob } from "./execution-lease";
import { beginOperatingPlanning, recordOperatingProposal } from "./planning";
import { routeAuthorizedOperatingJob } from "./review-routing";
import { invokeLeasedOperatingTool, operatingExecutionIdempotencyKey } from "./tool-dispatch";
import type { ExternalToolResult, OperatingSourceEnvironment, OperatingToolAdapter } from "./types";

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
    throw new Error("operating evidence attestation tests refuse non-local databases");
  }
}

function executionOf(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  const execution = (value as { execution?: unknown }).execution;
  return execution && typeof execution === "object" ? (execution as Record<string, unknown>) : null;
}

function planHashOf(value: { planHash?: unknown } | null | undefined): string {
  return typeof value?.planHash === "string" ? value.planHash : "";
}

function gamespeedResult(
  key: string,
  sourceSystem: string,
  overrides: Partial<ExternalToolResult> = {},
): ExternalToolResult {
  return {
    status: "completed",
    sourceSystem,
    externalAthleteId: "ext-gs-1",
    eventType: "gamespeed.round.completed",
    eventId: "evt-round-1",
    idempotencyKey: key,
    occurredAt: "2026-10-03T12:00:00.000Z",
    subject: "Round captured",
    payload: {
      metrics: { score: 88 },
      attributes: { client_round_id: "round-001" },
    },
    units: { score: "points" },
    ...overrides,
  };
}

describe.skipIf(!databaseUrl)("operating evidence attestation on disposable postgres", () => {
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
    const triggers = await sqlClient<{ tgname: string }[]>`
      SELECT tgname FROM pg_trigger
      WHERE NOT tgisinternal AND tgname LIKE 'operating_phase%'
    `;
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
    expect(triggers).toEqual([]);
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

  async function heldReceipt(
    label: string,
    options: {
      mode: "sync" | "async";
      sourceSystem?: string;
      sourceEnvironment?: OperatingSourceEnvironment;
      completed?: (key: string, sourceSystem: string) => ExternalToolResult;
      linkIdentity?: boolean;
    },
  ) {
    const sourceSystem = options.sourceSystem ?? "gamespeed";
    const sourceEnvironment = options.sourceEnvironment ?? (options.mode === "sync" ? "local" : "staging");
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
        objective: `Attest ${label}`,
        taskType: "baseline_measurement",
        idempotencyKey: `attest-${randomUUID()}`,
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
    const key = operatingExecutionIdempotencyKey({
      jobId: queued.id,
      taskType: "baseline_measurement",
      planHash: planHashOf(recorded.resultRef),
      proposalVersion: recorded.proposalVersion,
    });
    const externalAthleteId = `ext-${randomUUID()}`;
    const completed = {
      ...(options.completed ?? gamespeedResult)(key, sourceSystem),
      externalAthleteId,
    };
    const adapter: OperatingToolAdapter = {
      sourceSystem,
      sourceEnvironment,
      async invoke(input) {
        if (options.mode === "sync") return completed;
        return {
          status: "waiting",
          sourceSystem,
          externalAthleteId: completed.externalAthleteId,
          eventType: "measurement.pending",
          eventId: "evt-wait-1",
          idempotencyKey: input.executionIdempotencyKey,
          occurredAt: "2026-10-03T12:00:00.000Z",
          subject: "Waiting for round",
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
    if (options.mode === "async") {
      await recordOperatingEvidenceResult(
        db,
        { jobId: queued.id, athleteId: athlete.id, result: completed },
        enabled,
      );
    }
    if (options.linkIdentity !== false) {
      await db.insert(athleteExternalIdentities).values({
        athleteId: athlete.id,
        sourceApp: sourceSystem,
        externalAthleteId: completed.externalAthleteId,
        status: "linked",
        linkedBy: "test",
      });
    }
    return { owner, athlete, consent, jobId: queued.id, key, result: completed };
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
  }

  async function receiptsFor(jobId: string) {
    return db.select().from(evidenceReceipts).where(eq(evidenceReceipts.jobId, jobId));
  }

  async function eventsFor(jobId: string) {
    return db.select().from(operatingJobEvents).where(eq(operatingJobEvents.jobId, jobId));
  }

  function attestationEvents(
    events: { fromState: string | null; toState: string; detail: unknown }[],
  ) {
    return events.filter((event) => {
      const detail = event.detail;
      return (
        event.fromState === "waiting_external" &&
        event.toState === "waiting_external" &&
        !!detail &&
        typeof detail === "object" &&
        (detail as { event?: string }).event === "evidence_source_attested"
      );
    });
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
      .select()
      .from(athleteExternalIdentities)
      .where(eq(athleteExternalIdentities.athleteId, athleteId));
    const graph = await db
      .select({ id: athleteGraphEvidence.id })
      .from(athleteGraphEvidence)
      .where(eq(athleteGraphEvidence.athleteId, athleteId));
    const observations = await db
      .select({ id: athleteObservations.id })
      .from(athleteObservations)
      .where(eq(athleteObservations.athleteId, athleteId));
    return {
      deliveries: deliveries.length,
      signals: signals.length,
      reports: reports.length,
      identities,
      graph: graph.length,
      observations: observations.length,
    };
  }

  function rejection(error: unknown) {
    const code =
      error instanceof OperatingEvidenceVerificationError || error instanceof OperatingEvidenceError
        ? error.code
        : "other";
    return { code, message: error instanceof Error ? error.message : "" };
  }

  async function attest(jobId: string, athleteId: string) {
    return attestHeldOperatingEvidence(db, { jobId, athleteId }, enabled);
  }

  it("attests a synchronous held receipt and does not apply it", async () => {
    const prepared = await heldReceipt("attest-sync", { mode: "sync" });
    const before = await downstream(prepared.athlete.id, prepared.jobId);
    const attested = await attest(prepared.jobId, prepared.athlete.id);
    const stored = await storedJob(prepared.jobId);
    const receipts = await receiptsFor(prepared.jobId);
    const events = attestationEvents(await eventsFor(prepared.jobId));
    const after = await downstream(prepared.athlete.id, prepared.jobId);
    expect(attested.verificationStatus).toBe("source_attested");
    expect(attested.replayed).toBe(false);
    expect(attested.receiptId).toBe(receipts[0]?.id);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.verificationStatus).toBe("source_attested");
    expect(receipts[0]?.verificationStatus).not.toBe("operator_verified");
    expect(receipts[0]?.appReportId).toBeNull();
    expect(stored?.state).toBe("waiting_external");
    expect(stored?.state).not.toBe("completed");
    expect(stored?.evidenceIds).toEqual([]);
    expect(events).toHaveLength(1);
    expect(Object.keys(events[0]?.detail ?? {}).sort()).toEqual([
      "event",
      "integrityHash",
      "receiptId",
      "sourceSystem",
    ]);
    expect(JSON.stringify(events[0]?.detail)).not.toContain(plan.summary);
    expect(JSON.stringify(events[0]?.detail)).not.toContain("Round captured");
    expect(after).toEqual({ ...before, identities: before.identities });
    expect(after.reports).toBe(0);
    expect(after.signals).toBe(0);
    expect(after.deliveries).toBe(0);
    expect(after.graph).toBe(0);
    expect(after.observations).toBe(0);
    expect(after.identities).toHaveLength(1);
    expect(after.identities[0]?.status).toBe("linked");
    expect(after.identities[0]?.externalAthleteId).toBe(prepared.result.externalAthleteId);
  });

  it("attests an asynchronous held receipt and does not apply it", async () => {
    const prepared = await heldReceipt("attest-async", { mode: "async" });
    const before = await downstream(prepared.athlete.id, prepared.jobId);
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
    const attested = await attest(prepared.jobId, prepared.athlete.id);
    const stored = await storedJob(prepared.jobId);
    const receipts = await receiptsFor(prepared.jobId);
    const after = await downstream(prepared.athlete.id, prepared.jobId);
    expect(attested.verificationStatus).toBe("source_attested");
    expect(attested.replayed).toBe(false);
    expect(attested.sourceEnvironment).toBe("staging");
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.verificationStatus).toBe("source_attested");
    expect(receipts[0]?.appReportId).toBeNull();
    expect(stored?.state).toBe("waiting_external");
    expect(stored?.evidenceIds).toEqual([]);
    expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect(after.reports).toBe(0);
    expect(after.signals).toBe(0);
    expect(after.deliveries).toBe(0);
    expect(after.graph).toBe(0);
    expect(after.observations).toBe(0);
    expect(after.identities.map((row) => row.id)).toEqual(before.identities.map((row) => row.id));
  });

  it("leaves the receipt held when current consent is revoked", async () => {
    const prepared = await heldReceipt("attest-consent", { mode: "async" });
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, prepared.consent.id));
    const attested = await attest(prepared.jobId, prepared.athlete.id);
    expect(attested.verificationStatus).toBe("held");
    expect(attested.replayed).toBe(false);
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
  });

  it("leaves the receipt held when the current owner relationship is revoked", async () => {
    const prepared = await heldReceipt("attest-owner", { mode: "async" });
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, prepared.athlete.id));
    const attested = await attest(prepared.jobId, prepared.athlete.id);
    expect(attested.verificationStatus).toBe("held");
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
  });

  it("leaves the receipt held without a matching linked identity", async () => {
    const missing = await heldReceipt("attest-identity-missing", { mode: "async", linkIdentity: false });
    const missingResult = await attest(missing.jobId, missing.athlete.id);
    expect(missingResult.verificationStatus).toBe("held");
    expect(await downstream(missing.athlete.id, missing.jobId)).toMatchObject({ identities: [] });

    const wrong = await heldReceipt("attest-identity-wrong", { mode: "async", linkIdentity: false });
    const [other] = await db
      .insert(athletes)
      .values({ userId: wrong.owner.id, gradYear: 2028, displayName: "other-athlete" })
      .returning();
    await db.insert(athleteExternalIdentities).values({
      athleteId: other.id,
      sourceApp: "gamespeed",
      externalAthleteId: wrong.result.externalAthleteId,
      status: "linked",
      linkedBy: "test",
    });
    expect((await attest(wrong.jobId, wrong.athlete.id)).verificationStatus).toBe("held");

    const disconnected = await heldReceipt("attest-identity-disconnected", {
      mode: "async",
      linkIdentity: false,
    });
    await db.insert(athleteExternalIdentities).values({
      athleteId: disconnected.athlete.id,
      sourceApp: "gamespeed",
      externalAthleteId: disconnected.result.externalAthleteId,
      status: "disconnected",
      linkedBy: "test",
    });
    expect((await attest(disconnected.jobId, disconnected.athlete.id)).verificationStatus).toBe("held");
    const disconnectedRow = await downstream(disconnected.athlete.id, disconnected.jobId);
    expect(disconnectedRow.identities[0]?.status).toBe("disconnected");

    const conflicted = await heldReceipt("attest-identity-conflict", { mode: "async", linkIdentity: false });
    await db.insert(athleteExternalIdentities).values({
      athleteId: conflicted.athlete.id,
      sourceApp: "gamespeed",
      externalAthleteId: conflicted.result.externalAthleteId,
      status: "conflict",
      linkedBy: "test",
    });
    expect((await attest(conflicted.jobId, conflicted.athlete.id)).verificationStatus).toBe("held");

    const review = await heldReceipt("attest-identity-review", { mode: "async", linkIdentity: false });
    await db.insert(athleteExternalIdentities).values({
      athleteId: review.athlete.id,
      sourceApp: "gamespeed",
      externalAthleteId: review.result.externalAthleteId,
      status: "review",
      linkedBy: "test",
    });
    expect((await attest(review.jobId, review.athlete.id)).verificationStatus).toBe("held");
    expect((await downstream(review.athlete.id, review.jobId)).identities[0]?.status).toBe("review");

    for (const prepared of [missing, wrong, disconnected, conflicted, review]) {
      expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
      expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
      expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    }
  });

  it("leaves the receipt held when the stored source is not intelligence-compatible", async () => {
    const prepared = await heldReceipt("attest-source", {
      mode: "async",
      sourceSystem: "synthetic-lab",
      completed: (key, sourceSystem) =>
        gamespeedResult(key, sourceSystem, {
          eventType: "measurement.recorded",
          payload: { metric: "sprint", value: 4.5 },
        }),
    });
    const attested = await attest(prepared.jobId, prepared.athlete.id);
    expect(attested.verificationStatus).toBe("held");
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
    expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    expect((await downstream(prepared.athlete.id, prepared.jobId)).identities).toHaveLength(1);
  });

  it("leaves the receipt held when the stored environment is not allowlisted", async () => {
    const prepared = await heldReceipt("attest-environment", { mode: "async" });
    const stored = await storedJob(prepared.jobId);
    const resultRef = stored?.resultRef as Record<string, unknown>;
    const execution = executionOf(resultRef);
    await db
      .update(operatingJobs)
      .set({ resultRef: { ...resultRef, execution: { ...execution, sourceEnvironment: "qa" } } })
      .where(eq(operatingJobs.id, prepared.jobId));
    const attested = await attest(prepared.jobId, prepared.athlete.id);
    expect(attested.verificationStatus).toBe("held");
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
  });

  it("leaves the receipt held when the intelligence contract rejects the payload", async () => {
    const prepared = await heldReceipt("attest-contract", {
      mode: "async",
      completed: (key, sourceSystem) =>
        gamespeedResult(key, sourceSystem, {
          eventType: "gamespeed.round.completed",
          payload: { metric: "sprint", value: 4.5 },
        }),
    });
    const attested = await attest(prepared.jobId, prepared.athlete.id);
    const receipts = await receiptsFor(prepared.jobId);
    expect(attested.verificationStatus).toBe("held");
    expect(receipts[0]?.verificationStatus).toBe("held");
    expect(receipts[0]?.ingestRef).toMatchObject({ payload: { metric: "sprint", value: 4.5 } });
    expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    expect((await downstream(prepared.athlete.id, prepared.jobId)).reports).toBe(0);
  });

  it("rejects a tampered receipt payload or integrity hash", async () => {
    const payloadJob = await heldReceipt("attest-tamper-payload", { mode: "async" });
    const original = (await receiptsFor(payloadJob.jobId))[0];
    const ingest = original?.ingestRef as Record<string, unknown>;
    await db
      .update(evidenceReceipts)
      .set({
        ingestRef: {
          ...ingest,
          payload: { metrics: { score: 1 }, attributes: { client_round_id: "tampered" } },
        },
      })
      .where(eq(evidenceReceipts.id, original!.id));
    const payloadError = await attest(payloadJob.jobId, payloadJob.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(payloadError).toMatchObject({ code: "evidence_rejected" });
    expect(payloadError?.message).not.toContain(plan.summary);
    expect((await receiptsFor(payloadJob.jobId))[0]?.verificationStatus).toBe("held");

    const hashJob = await heldReceipt("attest-tamper-hash", { mode: "sync" });
    const hashed = (await receiptsFor(hashJob.jobId))[0];
    await db
      .update(evidenceReceipts)
      .set({ integrityHash: "ab".repeat(32) })
      .where(eq(evidenceReceipts.id, hashed!.id));
    const hashError = await attest(hashJob.jobId, hashJob.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(hashError).toMatchObject({ code: "evidence_rejected" });
    expect((await receiptsFor(hashJob.jobId))[0]?.verificationStatus).toBe("held");
    expect(attestationEvents(await eventsFor(hashJob.jobId))).toHaveLength(0);
  });

  it("rejects a tampered plan or authorization hash", async () => {
    const tamperedPlan = await heldReceipt("attest-tamper-plan", { mode: "async" });
    const storedPlan = await storedJob(tamperedPlan.jobId);
    const resultRef = storedPlan?.resultRef as { plan: typeof plan; planHash: string; execution?: unknown };
    await db
      .update(operatingJobs)
      .set({ resultRef: { ...resultRef, plan: { ...resultRef.plan, summary: "Tampered summary" } } })
      .where(eq(operatingJobs.id, tamperedPlan.jobId));
    const planError = await attest(tamperedPlan.jobId, tamperedPlan.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(planError).toMatchObject({ code: "evidence_rejected" });
    expect(planError?.message).not.toContain(plan.summary);
    expect((await receiptsFor(tamperedPlan.jobId))[0]?.verificationStatus).toBe("held");

    const tamperedAuth = await heldReceipt("attest-tamper-auth", { mode: "async" });
    await db
      .update(operatingJobs)
      .set({ authorizationPlanHash: "ab".repeat(32) })
      .where(eq(operatingJobs.id, tamperedAuth.jobId));
    const authError = await attest(tamperedAuth.jobId, tamperedAuth.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(authError).toMatchObject({ code: "evidence_rejected" });
    expect((await receiptsFor(tamperedAuth.jobId))[0]?.verificationStatus).toBe("held");
    expect((await storedJob(tamperedAuth.jobId))?.state).toBe("waiting_external");
    expect(attestationEvents(await eventsFor(tamperedAuth.jobId))).toHaveLength(0);
  });

  it("leaves the receipt held when the attestation event fails", async () => {
    const prepared = await heldReceipt("attest-event-fail", { mode: "async" });
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2kb1_fail_attest_event()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.detail->>'event' = 'evidence_source_attested' THEN
          RAISE EXCEPTION 'phase2kb1 attestation event failed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2kb1_fail_attest_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2kb1_fail_attest_event()
    `);
    try {
      const error = await attest(prepared.jobId, prepared.athlete.id).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      expect(error).toMatchObject({ code: "evidence_failed" });
      expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
      expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
      expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2kb1_fail_attest_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2kb1_fail_attest_event()`);
    }
  });

  it("does not append a second event for an exact attestation replay", async () => {
    const prepared = await heldReceipt("attest-replay", { mode: "async" });
    const first = await attest(prepared.jobId, prepared.athlete.id);
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, prepared.consent.id));
    const replay = await attest(prepared.jobId, prepared.athlete.id);
    expect(first.replayed).toBe(false);
    expect(replay.replayed).toBe(true);
    expect(replay.receiptId).toBe(first.receiptId);
    expect(replay.verificationStatus).toBe("source_attested");
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("source_attested");
    expect(attestationEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
  });

  it("accepts an exact external result replay after attestation", async () => {
    const prepared = await heldReceipt("attest-callback", { mode: "async" });
    await attest(prepared.jobId, prepared.athlete.id);
    const replay = await recordOperatingEvidenceResult(
      db,
      { jobId: prepared.jobId, athleteId: prepared.athlete.id, result: prepared.result },
      enabled,
    );
    const receipts = await receiptsFor(prepared.jobId);
    expect(replay.replayed).toBe(true);
    expect(replay.verificationStatus).toBe("source_attested");
    expect(replay.receiptId).toBe(receipts[0]?.id);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.verificationStatus).toBe("source_attested");
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    expect((await downstream(prepared.athlete.id, prepared.jobId)).reports).toBe(0);
  });

  it("rejects a conflicting result that reuses the execution key", async () => {
    const prepared = await heldReceipt("attest-conflict", { mode: "async" });
    await attest(prepared.jobId, prepared.athlete.id);
    const conflict = await recordOperatingEvidenceResult(
      db,
      {
        jobId: prepared.jobId,
        athleteId: prepared.athlete.id,
        result: gamespeedResult(prepared.key, "gamespeed", {
          payload: { metrics: { score: 1 }, attributes: { client_round_id: "other-round" } },
        }),
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const receipts = await receiptsFor(prepared.jobId);
    expect(conflict).toMatchObject({ code: "evidence_conflict" });
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.verificationStatus).toBe("source_attested");
    expect(receipts[0]?.ingestRef).toMatchObject({
      payload: { metrics: { score: 88 }, attributes: { client_round_id: "round-001" } },
    });
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
  });
});
