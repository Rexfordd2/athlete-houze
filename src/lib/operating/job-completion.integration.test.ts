import { randomUUID } from "node:crypto";
import { and, eq, inArray, or } from "drizzle-orm";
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
  intelligenceBriefs,
  intelligenceSnapshots,
  operatingConsents,
  operatingJobEvents,
  operatingJobs,
  reviewEvents,
  users,
} from "@/db/schema";
import { authorizeOperatingJob } from "./authorization";
import { createOperatingJob } from "./create";
import { recordOperatingEvidenceResult } from "./evidence-intake";
import { applySourceAttestedOperatingEvidence } from "./evidence-application";
import { attestHeldOperatingEvidence } from "./evidence-verification";
import { claimNextExecutableOperatingJob } from "./execution-lease";
import {
  completeEvidenceBackedOperatingJob,
  OperatingJobCompletionError,
} from "./job-completion";
import { beginOperatingPlanning, recordOperatingProposal } from "./planning";
import { approveOperatingJob } from "./review-decision";
import { routeAuthorizedOperatingJob } from "./review-routing";
import { invokeLeasedOperatingTool, operatingExecutionIdempotencyKey } from "./tool-dispatch";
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
    throw new Error("operating job completion tests refuse non-local databases");
  }
}

function planHashOf(value: { planHash?: unknown } | null | undefined): string {
  return typeof value?.planHash === "string" ? value.planHash : "";
}

function gamespeedResult(key: string, externalAthleteId: string, eventId: string): ExternalToolResult {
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
  };
}

describe.skipIf(!databaseUrl)("operating job completion on disposable postgres", () => {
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
        await db.delete(intelligenceBriefs).where(inArray(intelligenceBriefs.athleteId, athleteIds));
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

  async function preparedJob(label: string, taskType = "baseline_measurement", stage: "held" | "attested" | "applied" = "applied") {
    const externalAthleteId = `ext-${randomUUID()}`;
    const eventId = `evt${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const owner = await seedUser(`${label}-owner`);
    const reviewer = taskType === "baseline_measurement" ? null : await seedUser(`${label}-reviewer`, "admin");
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
    if (reviewer) {
      await db.insert(athleteUserRelationships).values({
        athleteId: athlete.id,
        userId: reviewer.id,
        relationshipType: "authorized_operator",
        status: "active",
        acceptedAt: new Date(),
      });
    }
    const queued = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: owner.id,
        objective: `Complete ${label}`,
        taskType,
        idempotencyKey: `complete-${randomUUID()}`,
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
    const routed = await routeAuthorizedOperatingJob(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    if (reviewer) {
      await approveOperatingJob(
        db,
        {
          jobId: queued.id,
          athleteId: athlete.id,
          reviewerUserId: reviewer.id,
          expectedPlanHash,
          expectedProposalVersion: routed.proposalVersion,
        },
        enabled,
      );
    }
    const lease = await claimNextExecutableOperatingJob(db, { workerId }, enabled);
    expect(lease?.jobId).toBe(queued.id);
    const key = operatingExecutionIdempotencyKey({
      jobId: queued.id,
      taskType,
      planHash: expectedPlanHash,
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
    await db.insert(athleteExternalIdentities).values({
      athleteId: athlete.id,
      sourceApp: "gamespeed",
      externalAthleteId,
      status: "linked",
      linkedBy: "test",
    });
    if (stage !== "held") {
      await attestHeldOperatingEvidence(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    }
    if (stage === "applied") {
      await applySourceAttestedOperatingEvidence(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    }
    return { owner, reviewer, athlete, consent, jobId: queued.id, externalAthleteId, eventId };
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

  function completionEvents(events: { fromState: string | null; toState: string; detail: unknown }[]) {
    return events.filter((event) => {
      const detail = event.detail;
      return (
        event.fromState === "waiting_external" &&
        event.toState === "completed" &&
        !!detail &&
        typeof detail === "object" &&
        (detail as { event?: string }).event === "operating_job_completed"
      );
    });
  }

  async function effects(athleteId: string, jobId: string) {
    const deliveries = await db
      .select({ id: athleteDeliveryItems.id })
      .from(athleteDeliveryItems)
      .where(eq(athleteDeliveryItems.jobId, jobId));
    const reports = await db.select({ id: appReports.id }).from(appReports).where(eq(appReports.athleteId, athleteId));
    const snapshots = await db
      .select({ id: intelligenceSnapshots.id })
      .from(intelligenceSnapshots)
      .where(eq(intelligenceSnapshots.athleteId, athleteId));
    const briefs = await db
      .select({ id: intelligenceBriefs.id })
      .from(intelligenceBriefs)
      .where(eq(intelligenceBriefs.athleteId, athleteId));
    const graph = await db
      .select({ id: athleteGraphEvidence.id })
      .from(athleteGraphEvidence)
      .where(eq(athleteGraphEvidence.athleteId, athleteId));
    const identities = await db
      .select({ id: athleteExternalIdentities.id, status: athleteExternalIdentities.status })
      .from(athleteExternalIdentities)
      .where(eq(athleteExternalIdentities.athleteId, athleteId));
    return {
      deliveries: deliveries.length,
      reports: reports.length,
      snapshots: snapshots.length,
      briefs: briefs.length,
      graph: graph.length,
      identities,
    };
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingJobCompletionError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  async function complete(jobId: string, athleteId: string) {
    return completeEvidenceBackedOperatingJob(db, { jobId, athleteId }, enabled);
  }

  it("completes an internal-safe job with one evidence id and one event", async () => {
    const prepared = await preparedJob("complete-safe");
    const before = await effects(prepared.athlete.id, prepared.jobId);
    const completed = await complete(prepared.jobId, prepared.athlete.id);
    const stored = await storedJob(prepared.jobId);
    const receipts = await receiptsFor(prepared.jobId);
    const events = completionEvents(await eventsFor(prepared.jobId));
    const after = await effects(prepared.athlete.id, prepared.jobId);
    expect(completed.replayed).toBe(false);
    expect(completed.state).toBe("completed");
    expect(completed.evidenceIds).toEqual([receipts[0]?.id]);
    expect(completed.appReportId).toBe(receipts[0]?.appReportId);
    expect(stored?.state).toBe("completed");
    expect(stored?.evidenceIds).toEqual(completed.evidenceIds);
    expect(receipts[0]?.verificationStatus).toBe("source_attested");
    expect(events).toHaveLength(1);
    expect(Object.keys(events[0]?.detail ?? {}).sort()).toEqual([
      "appReportId",
      "event",
      "receiptId",
      "sourceSystem",
      "verificationStatus",
    ]);
    expect(events[0]?.detail).toMatchObject({
      event: "operating_job_completed",
      receiptId: receipts[0]?.id,
      appReportId: receipts[0]?.appReportId,
      sourceSystem: "gamespeed",
      verificationStatus: "source_attested",
    });
    expect(JSON.stringify(events[0]?.detail)).not.toContain(prepared.externalAthleteId);
    expect(JSON.stringify(events[0]?.detail)).not.toContain(plan.summary);
    expect(after).toEqual(before);
  });

  it("completes a human-reviewed sensitive job", async () => {
    const prepared = await preparedJob("complete-review", "outbound_communication");
    const completed = await complete(prepared.jobId, prepared.athlete.id);
    expect(completed.replayed).toBe(false);
    expect(completed.state).toBe("completed");
    expect(completed.evidenceIds).toHaveLength(1);
    expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect((await receiptsFor(prepared.jobId))[0]?.verificationStatus).toBe("source_attested");
  });

  it("completes an approved unknown task only with the review evidence", async () => {
    const missing = await preparedJob("complete-unknown-missing", "totally_unknown_future_action");
    await db
      .delete(reviewEvents)
      .where(and(eq(reviewEvents.entityId, missing.jobId), eq(reviewEvents.eventType, "submitted")));
    const missingError = await complete(missing.jobId, missing.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(missingError).toMatchObject({ code: "completion_rejected" });
    expect((await storedJob(missing.jobId))?.state).toBe("waiting_external");
    expect((await storedJob(missing.jobId))?.evidenceIds).toEqual([]);
    expect(completionEvents(await eventsFor(missing.jobId))).toHaveLength(0);

    const approved = await preparedJob("complete-unknown", "totally_unknown_future_action");
    const completed = await complete(approved.jobId, approved.athlete.id);
    expect(completed.replayed).toBe(false);
    expect(completed.evidenceIds).toHaveLength(1);
    expect(completionEvents(await eventsFor(approved.jobId))).toHaveLength(1);
  });

  it("does not complete a held or unapplied receipt", async () => {
    const held = await preparedJob("complete-held", "baseline_measurement", "held");
    const heldError = await complete(held.jobId, held.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(heldError).toMatchObject({ code: "completion_rejected" });
    expect((await storedJob(held.jobId))?.state).toBe("waiting_external");
    expect((await receiptsFor(held.jobId))[0]?.verificationStatus).toBe("held");

    const attested = await preparedJob("complete-unapplied", "baseline_measurement", "attested");
    const attestedError = await complete(attested.jobId, attested.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(attestedError).toMatchObject({ code: "completion_rejected" });
    expect((await storedJob(attested.jobId))?.state).toBe("waiting_external");
    expect((await receiptsFor(attested.jobId))[0]?.appReportId).toBeNull();
    expect(completionEvents(await eventsFor(attested.jobId))).toHaveLength(0);
  });

  it("blocks a missing, wrong-athlete, or mismatched report", async () => {
    const missing = await preparedJob("complete-missing-report");
    await db
      .update(evidenceReceipts)
      .set({ appReportId: null })
      .where(eq(evidenceReceipts.jobId, missing.jobId));
    const missingError = await complete(missing.jobId, missing.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(missingError).toMatchObject({ code: "completion_rejected" });

    const dangling = await preparedJob("complete-dangling-report");
    await db
      .update(evidenceReceipts)
      .set({ appReportId: randomUUID() })
      .where(eq(evidenceReceipts.jobId, dangling.jobId));
    const danglingError = await complete(dangling.jobId, dangling.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(danglingError).toMatchObject({ code: "completion_rejected" });

    const mismatched = await preparedJob("complete-mismatched-report");
    const [report] = await db.select().from(appReports).where(eq(appReports.athleteId, mismatched.athlete.id));
    await db
      .update(appReports)
      .set({ eventType: "gamespeed.round.changed" })
      .where(eq(appReports.id, report!.id));
    const mismatchedError = await complete(mismatched.jobId, mismatched.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(mismatchedError).toMatchObject({ code: "completion_rejected" });

    const other = await preparedJob("complete-other-athlete");
    const stranger = await seedUser("complete-stranger");
    const [otherAthlete] = await db
      .insert(athletes)
      .values({ userId: stranger.id, gradYear: 2028, displayName: "stranger" })
      .returning();
    const wrongAthlete = await complete(other.jobId, otherAthlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(wrongAthlete).toMatchObject({ code: "not_found" });
    expect(wrongAthlete?.message).not.toContain(other.externalAthleteId);
    expect((await storedJob(other.jobId))?.state).toBe("waiting_external");
    expect((await storedJob(missing.jobId))?.evidenceIds).toEqual([]);
    expect((await storedJob(dangling.jobId))?.evidenceIds).toEqual([]);
    expect((await storedJob(mismatched.jobId))?.evidenceIds).toEqual([]);
  });

  it("rejects tampered report, receipt, plan, authorization, and review evidence", async () => {
    const reportTamper = await preparedJob("complete-tamper-report");
    const [report] = await db.select().from(appReports).where(eq(appReports.athleteId, reportTamper.athlete.id));
    await db
      .update(appReports)
      .set({ payload: { metrics: { score: 1 } } })
      .where(eq(appReports.id, report!.id));
    const reportError = await complete(reportTamper.jobId, reportTamper.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(reportError).toMatchObject({ code: "completion_rejected" });

    const receiptTamper = await preparedJob("complete-tamper-receipt");
    await db
      .update(evidenceReceipts)
      .set({ integrityHash: "ab".repeat(32) })
      .where(eq(evidenceReceipts.jobId, receiptTamper.jobId));
    const receiptError = await complete(receiptTamper.jobId, receiptTamper.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(receiptError).toMatchObject({ code: "completion_rejected" });

    const planTamper = await preparedJob("complete-tamper-plan");
    await sqlClient`
      UPDATE operating_jobs
      SET result_ref = jsonb_set(result_ref, '{plan,summary}', '"Changed summary"'::jsonb)
      WHERE id = ${planTamper.jobId}::uuid
    `;
    const planError = await complete(planTamper.jobId, planTamper.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(planError).toMatchObject({ code: "completion_rejected" });

    const authorizationTamper = await preparedJob("complete-tamper-authorization");
    await db
      .update(operatingJobs)
      .set({ authorizationPlanHash: "cd".repeat(32) })
      .where(eq(operatingJobs.id, authorizationTamper.jobId));
    const authorizationError = await complete(authorizationTamper.jobId, authorizationTamper.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(authorizationError).toMatchObject({ code: "completion_rejected" });

    const reviewTamper = await preparedJob("complete-tamper-review", "outbound_communication");
    await db
      .delete(reviewEvents)
      .where(and(eq(reviewEvents.entityId, reviewTamper.jobId), eq(reviewEvents.eventType, "approved")));
    const reviewError = await complete(reviewTamper.jobId, reviewTamper.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(reviewError).toMatchObject({ code: "completion_rejected" });

    for (const jobId of [
      reportTamper.jobId,
      receiptTamper.jobId,
      planTamper.jobId,
      authorizationTamper.jobId,
      reviewTamper.jobId,
    ]) {
      expect((await storedJob(jobId))?.state).toBe("waiting_external");
      expect((await storedJob(jobId))?.evidenceIds).toEqual([]);
      expect(completionEvents(await eventsFor(jobId))).toHaveLength(0);
    }
  });

  it("blocks completion when the owner relationship or consent is revoked", async () => {
    const ownerRevoked = await preparedJob("complete-owner-revoked");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked" })
      .where(eq(athleteUserRelationships.athleteId, ownerRevoked.athlete.id));
    const ownerError = await complete(ownerRevoked.jobId, ownerRevoked.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(ownerError).toMatchObject({ code: "unauthorized_athlete" });
    expect(ownerError?.message).not.toContain(ownerRevoked.externalAthleteId);

    const consentRevoked = await preparedJob("complete-consent-revoked");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentRevoked.consent.id));
    const consentError = await complete(consentRevoked.jobId, consentRevoked.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect((await storedJob(ownerRevoked.jobId))?.state).toBe("waiting_external");
    expect((await storedJob(consentRevoked.jobId))?.state).toBe("waiting_external");
    expect((await storedJob(ownerRevoked.jobId))?.evidenceIds).toEqual([]);
    expect((await storedJob(consentRevoked.jobId))?.evidenceIds).toEqual([]);

    const locked = await preparedJob("complete-locked");
    await db.update(operatingJobs).set({ lockedBy: workerId }).where(eq(operatingJobs.id, locked.jobId));
    const lockedError = await complete(locked.jobId, locked.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(lockedError).toMatchObject({ code: "completion_rejected" });
    expect((await storedJob(locked.jobId))?.state).toBe("waiting_external");
  });

  it("does not complete when consent revocation commits before the gate", async () => {
    const prepared = await preparedJob("complete-consent-race");
    const locker = postgres(databaseUrl, { max: 1 });
    const watcher = postgres(databaseUrl, { max: 1 });
    let transactionOpen = false;
    let pending: Promise<{ code: string; message: string } | null> | undefined;
    try {
      await locker.unsafe("BEGIN");
      transactionOpen = true;
      await locker`SELECT id FROM operating_consents WHERE id = ${prepared.consent.id}::uuid FOR UPDATE`;
      pending = complete(prepared.jobId, prepared.athlete.id).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const started = Date.now();
      let blocked = false;
      while (Date.now() - started < 8_000) {
        const rows = await watcher<{ wait_event_type: string | null }[]>`
          SELECT wait_event_type
          FROM pg_stat_activity
          WHERE datname = current_database()
            AND pid <> pg_backend_pid()
            AND state = 'active'
            AND query ILIKE '%target_job%'
            AND query ILIKE '%FOR UPDATE%'
        `;
        if (rows.some((row) => row.wait_event_type === "Lock")) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      if (!blocked) throw new Error("completion did not block on the consent lock");
      await locker`
        UPDATE operating_consents
        SET status = 'revoked', revoked_at = now(), updated_at = now()
        WHERE id = ${prepared.consent.id}::uuid
      `;
      await locker.unsafe("COMMIT");
      transactionOpen = false;
      const outcome = await pending;
      expect(outcome).toMatchObject({ code: "consent_inactive" });
      expect(outcome?.message).not.toContain(prepared.externalAthleteId);
      expect((await storedJob(prepared.jobId))?.state).toBe("waiting_external");
      expect((await storedJob(prepared.jobId))?.evidenceIds).toEqual([]);
      expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    } finally {
      if (transactionOpen) await locker.unsafe("ROLLBACK");
      await pending?.catch(() => undefined);
      await locker.end();
      await watcher.end();
    }
  });

  it("resolves two concurrent completions to one event", async () => {
    const prepared = await preparedJob("complete-concurrent");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const [first, second] = await Promise.all([
        completeEvidenceBackedOperatingJob(left, { jobId: prepared.jobId, athleteId: prepared.athlete.id }, enabled),
        completeEvidenceBackedOperatingJob(right, { jobId: prepared.jobId, athleteId: prepared.athlete.id }, enabled),
      ]);
      const replayed = [first.replayed, second.replayed].sort();
      expect(replayed).toEqual([false, true]);
      expect(first.evidenceIds).toEqual(second.evidenceIds);
      expect(first.evidenceIds).toHaveLength(1);
      expect(first.appReportId).toBe(second.appReportId);
      expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
      expect((await storedJob(prepared.jobId))?.state).toBe("completed");
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("returns an exact replay without another write", async () => {
    const prepared = await preparedJob("complete-replay");
    const first = await complete(prepared.jobId, prepared.athlete.id);
    const before = await storedJob(prepared.jobId);
    const eventCount = (await eventsFor(prepared.jobId)).length;
    const second = await complete(prepared.jobId, prepared.athlete.id);
    const after = await storedJob(prepared.jobId);
    expect(second.replayed).toBe(true);
    expect(second.evidenceIds).toEqual(first.evidenceIds);
    expect(second.appReportId).toBe(first.appReportId);
    expect(after?.evidenceIds).toEqual(before?.evidenceIds);
    expect(after?.updatedAt?.getTime()).toBe(before?.updatedAt?.getTime());
    expect(await eventsFor(prepared.jobId)).toHaveLength(eventCount);
    expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);

    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked" })
      .where(eq(athleteUserRelationships.userId, prepared.owner.id));
    const revoked = await complete(prepared.jobId, prepared.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(revoked).toMatchObject({ code: "unauthorized_athlete" });
    expect(revoked?.message).not.toContain(first.receiptId);
    expect(revoked?.message).not.toContain(prepared.externalAthleteId);
    expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
  });

  it("rejects a conflicting completion without replacing evidence", async () => {
    const prepared = await preparedJob("complete-conflict");
    const first = await complete(prepared.jobId, prepared.athlete.id);
    const replacement = randomUUID();
    await db
      .update(operatingJobs)
      .set({ evidenceIds: [replacement] })
      .where(eq(operatingJobs.id, prepared.jobId));
    const error = await complete(prepared.jobId, prepared.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const stored = await storedJob(prepared.jobId);
    expect(error).toMatchObject({ code: "completion_conflict" });
    expect(error?.message).not.toContain(first.receiptId);
    expect(stored?.state).toBe("completed");
    expect(stored?.evidenceIds).toEqual([replacement]);
    expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect(await effects(prepared.athlete.id, prepared.jobId)).toMatchObject({
      deliveries: 0,
      reports: 1,
      snapshots: 0,
      briefs: 0,
      graph: 0,
    });
  });

  it("rolls back completion when the completion event fails", async () => {
    const prepared = await preparedJob("complete-event-fail");
    const priorId = randomUUID();
    await db
      .update(operatingJobs)
      .set({ evidenceIds: [priorId] })
      .where(eq(operatingJobs.id, prepared.jobId));
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2kc1_fail_completion_event()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.detail->>'event' = 'operating_job_completed' THEN
          RAISE EXCEPTION 'phase2kc1 completion event failed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2kc1_fail_completion_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2kc1_fail_completion_event()
    `);
    try {
      const error = await complete(prepared.jobId, prepared.athlete.id).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      const stored = await storedJob(prepared.jobId);
      expect(error).toMatchObject({ code: "completion_failed" });
      expect(stored?.state).toBe("waiting_external");
      expect(stored?.evidenceIds).toEqual([priorId]);
      expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2kc1_fail_completion_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2kc1_fail_completion_event()`);
    }
    const recovered = await complete(prepared.jobId, prepared.athlete.id);
    expect(recovered.evidenceIds).toEqual([priorId, recovered.receiptId]);
    expect(completionEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect(await effects(prepared.athlete.id, prepared.jobId)).toMatchObject({
      deliveries: 0,
      reports: 1,
      snapshots: 0,
      briefs: 0,
      graph: 0,
    });
  });
});
