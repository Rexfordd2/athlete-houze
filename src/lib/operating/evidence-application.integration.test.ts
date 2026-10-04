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
  athleteUserRelationships,
  athletes,
  evidenceReceipts,
  intelligenceSnapshots,
  operatingConsents,
  operatingJobEvents,
  operatingJobs,
  reviewEvents,
  users,
} from "@/db/schema";
import { validateAppReport } from "@/lib/intelligence-spine/contract";
import {
  linkedIntelligenceBodyHash,
  prepareLinkedIntelligenceReport,
} from "@/lib/intelligence-spine/ingest";
import { authorizeOperatingJob } from "./authorization";
import { createOperatingJob } from "./create";
import { recordOperatingEvidenceResult } from "./evidence-intake";
import {
  OperatingEvidenceApplicationError,
  applySourceAttestedOperatingEvidence,
} from "./evidence-application";
import { attestHeldOperatingEvidence, candidateOperatingAppReport } from "./evidence-verification";
import { claimNextExecutableOperatingJob } from "./execution-lease";
import { beginOperatingPlanning, recordOperatingProposal } from "./planning";
import { routeAuthorizedOperatingJob } from "./review-routing";
import {
  invokeLeasedOperatingTool,
  operatingExecutionIdempotencyKey,
  validateOperatingToolResult,
} from "./tool-dispatch";
import type { ExternalToolResult, OperatingToolAdapter } from "./types";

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
    throw new Error("operating evidence application tests refuse non-local databases");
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
  externalAthleteId: string,
  eventId: string,
  overrides: Partial<ExternalToolResult> = {},
): ExternalToolResult {
  return {
    status: "completed",
    sourceSystem: "gamespeed",
    externalAthleteId,
    eventType: "gamespeed.round.completed",
    eventId,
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

describe.skipIf(!databaseUrl)("operating evidence application on disposable postgres", () => {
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
        await db.delete(appReports).where(inArray(appReports.athleteId, athleteIds));
        await db.delete(reviewEvents).where(inArray(reviewEvents.athleteId, athleteIds));
        await db.delete(athleteExternalIdentities).where(inArray(athleteExternalIdentities.athleteId, athleteIds));
        await db.delete(athleteGraphEvidence).where(inArray(athleteGraphEvidence.athleteId, athleteIds));
        await db.delete(intelligenceSnapshots).where(inArray(intelligenceSnapshots.athleteId, athleteIds));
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

  async function heldReceipt(label: string, options: { linkIdentity?: boolean } = {}) {
    const externalAthleteId = `ext-${randomUUID()}`;
    const eventId = `evt${randomUUID().replace(/-/g, "").slice(0, 16)}`;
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
        objective: `Apply ${label}`,
        taskType: "baseline_measurement",
        idempotencyKey: `apply-${randomUUID()}`,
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
    const completed = gamespeedResult(key, externalAthleteId, eventId);
    const adapter: OperatingToolAdapter = {
      sourceSystem: "gamespeed",
      sourceEnvironment: "staging",
      async invoke(input) {
        return {
          status: "waiting",
          sourceSystem: "gamespeed",
          externalAthleteId,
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
    await recordOperatingEvidenceResult(
      db,
      { jobId: queued.id, athleteId: athlete.id, result: completed },
      enabled,
    );
    if (options.linkIdentity !== false) {
      await db.insert(athleteExternalIdentities).values({
        athleteId: athlete.id,
        sourceApp: "gamespeed",
        externalAthleteId,
        status: "linked",
        linkedBy: "test",
      });
    }
    return { owner, athlete, consent, jobId: queued.id, key, result: completed, externalAthleteId, eventId };
  }

  async function attestedReceipt(label: string) {
    const prepared = await heldReceipt(label);
    await attestHeldOperatingEvidence(db, { jobId: prepared.jobId, athleteId: prepared.athlete.id }, enabled);
    return prepared;
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
  }

  async function receiptsFor(jobId: string) {
    return db.select().from(evidenceReceipts).where(eq(evidenceReceipts.jobId, jobId));
  }

  async function reportsFor(athleteId: string) {
    return db.select().from(appReports).where(eq(appReports.athleteId, athleteId));
  }

  async function eventsFor(jobId: string) {
    return db.select().from(operatingJobEvents).where(eq(operatingJobEvents.jobId, jobId));
  }

  function ingestionEvents(events: { fromState: string | null; toState: string; detail: unknown }[]) {
    return events.filter((event) => {
      const detail = event.detail;
      return (
        event.fromState === "waiting_external" &&
        event.toState === "waiting_external" &&
        !!detail &&
        typeof detail === "object" &&
        (detail as { event?: string }).event === "evidence_intelligence_ingested"
      );
    });
  }

  async function deliveriesFor(jobId: string) {
    return db.select({ id: athleteDeliveryItems.id }).from(athleteDeliveryItems).where(eq(athleteDeliveryItems.jobId, jobId));
  }

  async function snapshotsFor(athleteId: string) {
    return db
      .select({ id: intelligenceSnapshots.id })
      .from(intelligenceSnapshots)
      .where(eq(intelligenceSnapshots.athleteId, athleteId));
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingEvidenceApplicationError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  async function apply(jobId: string, athleteId: string) {
    return applySourceAttestedOperatingEvidence(db, { jobId, athleteId }, enabled);
  }

  async function expectedReport(prepared: Awaited<ReturnType<typeof attestedReceipt>>) {
    const job = await storedJob(prepared.jobId);
    const receipt = (await receiptsFor(prepared.jobId))[0];
    const execution = executionOf(job?.resultRef);
    const validated = validateOperatingToolResult(receipt?.ingestRef, {
      executionIdempotencyKey: prepared.key,
      sourceSystem: "gamespeed",
    });
    const reportedAt = receipt?.receivedAt instanceof Date ? receipt.receivedAt.toISOString() : "";
    const candidate = candidateOperatingAppReport({
      result: validated!,
      athleteId: prepared.athlete.id,
      reportedAt,
      correlationId: job?.correlationId ?? "",
      sourceEnvironment: execution?.sourceEnvironment === "staging" ? "staging" : "local",
    });
    const contract = validateAppReport(candidate);
    if (!contract.ok) throw new Error("fixture report did not validate");
    return prepareLinkedIntelligenceReport(contract.data, prepared.athlete.id);
  }

  async function insertReport(expected: Awaited<ReturnType<typeof expectedReport>>, overrides: Record<string, unknown> = {}) {
    const [row] = await db
      .insert(appReports)
      .values({
        schemaVersion: expected.schemaVersion,
        eventId: expected.eventId,
        eventType: expected.eventType,
        sourceApp: expected.sourceApp,
        sourceEnvironment: expected.sourceEnvironment,
        externalAthleteId: expected.externalAthleteId,
        athleteId: expected.athleteId,
        identityStatus: expected.identityStatus,
        occurredAt: new Date(expected.occurredAt),
        reportedAt: new Date(expected.reportedAt),
        idempotencyKey: expected.idempotencyKey,
        payload: expected.payload,
        units: expected.units,
        provenance: expected.provenance,
        confidence: expected.confidence,
        consent: expected.consent,
        rawBodyHash: linkedIntelligenceBodyHash(expected),
        processingStatus: expected.processingStatus,
        ...overrides,
      })
      .returning();
    return row;
  }

  it("applies a source-attested receipt and leaves the job waiting", async () => {
    const prepared = await attestedReceipt("apply-new");
    const applied = await apply(prepared.jobId, prepared.athlete.id);
    const stored = await storedJob(prepared.jobId);
    const receipts = await receiptsFor(prepared.jobId);
    const reports = await reportsFor(prepared.athlete.id);
    const events = ingestionEvents(await eventsFor(prepared.jobId));
    expect(applied.applied).toBe(true);
    expect(applied.replayed).toBe(false);
    expect(applied.verificationStatus).toBe("source_attested");
    expect(applied.appReportId).toBe(reports[0]?.id);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]?.verificationStatus).toBe("source_attested");
    expect(receipts[0]?.verificationStatus).not.toBe("operator_verified");
    expect(receipts[0]?.appReportId).toBe(reports[0]?.id);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.processingStatus).toBe("accepted");
    expect(reports[0]?.identityStatus).toBe("linked");
    expect(reports[0]?.sourceApp).toBe("gamespeed");
    expect(reports[0]?.sourceEnvironment).toBe("staging");
    expect(reports[0]?.provenance).toMatchObject({
      verificationStatus: "source_attested",
      sourceReferences: [{ type: "gamespeed", id: prepared.eventId }],
    });
    expect(reports[0]?.consent).toEqual({ sharingScope: "internal" });
    expect(JSON.stringify(reports[0]?.consent)).not.toContain("athleteConsent");
    expect(stored?.state).toBe("waiting_external");
    expect(stored?.evidenceIds).toEqual([]);
    expect(events).toHaveLength(1);
    expect(Object.keys(events[0]?.detail ?? {}).sort()).toEqual([
      "appReportId",
      "event",
      "eventId",
      "receiptId",
      "sourceSystem",
    ]);
    expect(JSON.stringify(events[0]?.detail)).not.toContain(plan.summary);
    expect(await deliveriesFor(prepared.jobId)).toHaveLength(0);
    expect(await snapshotsFor(prepared.athlete.id)).toHaveLength(0);
  });

  it("replays an exact application without a second report or event", async () => {
    const prepared = await attestedReceipt("apply-replay");
    const first = await apply(prepared.jobId, prepared.athlete.id);
    const second = await apply(prepared.jobId, prepared.athlete.id);
    expect(second.replayed).toBe(true);
    expect(second.appReportId).toBe(first.appReportId);
    expect(await reportsFor(prepared.athlete.id)).toHaveLength(1);
    expect(ingestionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("source_attested");
  });

  it("resolves concurrent application to one report and one binding event", async () => {
    const prepared = await attestedReceipt("apply-concurrent");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const [first, second] = await Promise.all([
        applySourceAttestedOperatingEvidence(left, { jobId: prepared.jobId, athleteId: prepared.athlete.id }, enabled),
        applySourceAttestedOperatingEvidence(right, { jobId: prepared.jobId, athleteId: prepared.athlete.id }, enabled),
      ]);
      expect(first.appReportId).toBe(second.appReportId);
      expect(first.applied).toBe(true);
      expect(second.applied).toBe(true);
      expect(await reportsFor(prepared.athlete.id)).toHaveLength(1);
      expect(ingestionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
      expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBe(first.appReportId);
      expect((await storedJob(prepared.jobId))?.evidenceIds).toEqual([]);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("rejects a held receipt before any report is created", async () => {
    const prepared = await heldReceipt("apply-held");
    const error = await apply(prepared.jobId, prepared.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "evidence_rejected" });
    expect(await reportsFor(prepared.athlete.id)).toHaveLength(0);
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("held");
    expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBeNull();
  });

  it("does not create a report when current consent is revoked", async () => {
    const prepared = await attestedReceipt("apply-consent");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, prepared.consent.id));
    const applied = await apply(prepared.jobId, prepared.athlete.id);
    expect(applied.applied).toBe(false);
    expect(applied.appReportId).toBeNull();
    expect(await reportsFor(prepared.athlete.id)).toHaveLength(0);
    expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBeNull();
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
  });

  it("does not create a report when the owner relationship is revoked", async () => {
    const prepared = await attestedReceipt("apply-owner");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.athleteId, prepared.athlete.id));
    const applied = await apply(prepared.jobId, prepared.athlete.id);
    expect(applied.applied).toBe(false);
    expect(await reportsFor(prepared.athlete.id)).toHaveLength(0);
    expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBeNull();
  });

  it("does not create a report without an exact linked identity", async () => {
    const missing = await attestedReceipt("apply-identity-missing");
    await db.delete(athleteExternalIdentities).where(eq(athleteExternalIdentities.athleteId, missing.athlete.id));
    expect((await apply(missing.jobId, missing.athlete.id)).applied).toBe(false);

    const disconnected = await attestedReceipt("apply-identity-disconnected");
    await db
      .update(athleteExternalIdentities)
      .set({ status: "disconnected" })
      .where(eq(athleteExternalIdentities.athleteId, disconnected.athlete.id));
    expect((await apply(disconnected.jobId, disconnected.athlete.id)).applied).toBe(false);

    const wrong = await attestedReceipt("apply-identity-wrong");
    const [other] = await db
      .insert(athletes)
      .values({ userId: wrong.owner.id, gradYear: 2028, displayName: "other-athlete" })
      .returning();
    await db
      .update(athleteExternalIdentities)
      .set({ athleteId: other.id })
      .where(eq(athleteExternalIdentities.externalAthleteId, wrong.externalAthleteId));
    expect((await apply(wrong.jobId, wrong.athlete.id)).applied).toBe(false);

    for (const prepared of [missing, disconnected, wrong]) {
      expect(await reportsFor(prepared.athlete.id)).toHaveLength(0);
      expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBeNull();
      expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    }
  });

  it("rejects a tampered receipt or authorization before creating a report", async () => {
    const tampered = await attestedReceipt("apply-tamper-hash");
    const receipt = (await receiptsFor(tampered.jobId))[0];
    await db
      .update(evidenceReceipts)
      .set({ integrityHash: "ab".repeat(32) })
      .where(eq(evidenceReceipts.id, receipt!.id));
    const hashError = await apply(tampered.jobId, tampered.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(hashError).toMatchObject({ code: "evidence_rejected" });
    expect(await reportsFor(tampered.athlete.id)).toHaveLength(0);

    const tamperedPlan = await attestedReceipt("apply-tamper-plan");
    const storedPlan = await storedJob(tamperedPlan.jobId);
    const resultRef = storedPlan?.resultRef as { plan: typeof plan };
    await db
      .update(operatingJobs)
      .set({ resultRef: { ...storedPlan!.resultRef, plan: { ...resultRef.plan, summary: "Tampered summary" } } })
      .where(eq(operatingJobs.id, tamperedPlan.jobId));
    const planError = await apply(tamperedPlan.jobId, tamperedPlan.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(planError).toMatchObject({ code: "evidence_rejected" });
    expect(planError?.message).not.toContain(plan.summary);
    expect(await reportsFor(tamperedPlan.athlete.id)).toHaveLength(0);
    expect((await storedJob(tamperedPlan.jobId))?.state).toBe("waiting_external");
  });

  it("links an exact preexisting report without creating another", async () => {
    const prepared = await attestedReceipt("apply-preexisting");
    const expected = await expectedReport(prepared);
    const existing = await insertReport(expected);
    const applied = await apply(prepared.jobId, prepared.athlete.id);
    const reports = await reportsFor(prepared.athlete.id);
    expect(applied.applied).toBe(true);
    expect(applied.appReportId).toBe(existing.id);
    expect(reports).toHaveLength(1);
    expect(ingestionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBe(existing.id);
  });

  it("rejects the same idempotency key when the stored report differs", async () => {
    const prepared = await attestedReceipt("apply-idempotency-conflict");
    const expected = await expectedReport(prepared);
    await insertReport(expected, {
      eventId: `evt${randomUUID().replace(/-/g, "").slice(0, 16)}`,
      payload: { metrics: { score: 1 }, attributes: { client_round_id: "other-round" } },
    });
    const error = await apply(prepared.jobId, prepared.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "evidence_conflict" });
    expect(await reportsFor(prepared.athlete.id)).toHaveLength(1);
    expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBeNull();
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
  });

  it("rejects an incompatible report that reuses the event id", async () => {
    const prepared = await attestedReceipt("apply-event-conflict");
    const expected = await expectedReport(prepared);
    await insertReport(expected, {
      idempotencyKey: `op_${"c".repeat(64)}`,
      payload: { metrics: { score: 2 }, attributes: { client_round_id: "event-conflict" } },
    });
    const error = await apply(prepared.jobId, prepared.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(error).toMatchObject({ code: "evidence_conflict" });
    expect(await reportsFor(prepared.athlete.id)).toHaveLength(1);
    expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBeNull();
  });

  it("binds an already inserted report after a crash before receipt linkage", async () => {
    const prepared = await attestedReceipt("apply-crash");
    const expected = await expectedReport(prepared);
    const existing = await insertReport(expected);
    const applied = await apply(prepared.jobId, prepared.athlete.id);
    expect(applied.appReportId).toBe(existing.id);
    expect(applied.replayed).toBe(false);
    expect(await reportsFor(prepared.athlete.id)).toHaveLength(1);
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("source_attested");
    expect(ingestionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
  });

  it("leaves the receipt unbound when the binding event fails, then recovers on retry", async () => {
    const prepared = await attestedReceipt("apply-bind-fail");
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2kb2_fail_bind_event()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.detail->>'event' = 'evidence_intelligence_ingested' THEN
          RAISE EXCEPTION 'phase2kb2 binding event failed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2kb2_fail_bind_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2kb2_fail_bind_event()
    `);
    try {
      const error = await apply(prepared.jobId, prepared.athlete.id).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const reports = await reportsFor(prepared.athlete.id);
      expect(error).toMatchObject({ code: "evidence_failed" });
      expect(reports).toHaveLength(1);
      expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBeNull();
      expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
      expect(ingestionEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2kb2_fail_bind_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2kb2_fail_bind_event()`);
    }
    const recovered = await apply(prepared.jobId, prepared.athlete.id);
    const reports = await reportsFor(prepared.athlete.id);
    expect(recovered.applied).toBe(true);
    expect(recovered.appReportId).toBe(reports[0]?.id);
    expect(reports).toHaveLength(1);
    expect((await receiptsFor(prepared.jobId))[0]?.appReportId).toBe(reports[0]?.id);
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("source_attested");
    expect(ingestionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
    expect((await storedJob(prepared.jobId))?.evidenceIds).toEqual([]);
  });
});
