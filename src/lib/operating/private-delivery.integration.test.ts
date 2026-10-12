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
  intelligenceBriefs,
  intelligenceSnapshots,
  operatingConsents,
  operatingJobEvents,
  operatingJobs,
  reviewEvents,
  users,
} from "@/db/schema";
import { defaultScopeForRelationship } from "@/lib/auth/permission-scopes";
import { authorizeOperatingJob } from "./authorization";
import { createOperatingJob } from "./create";
import { applySourceAttestedOperatingEvidence } from "./evidence-application";
import { recordOperatingEvidenceResult } from "./evidence-intake";
import { attestHeldOperatingEvidence } from "./evidence-verification";
import { claimNextExecutableOperatingJob } from "./execution-lease";
import { completeEvidenceBackedOperatingJob } from "./job-completion";
import { beginOperatingPlanning, recordOperatingProposal } from "./planning";
import {
  OperatingPrivateDeliveryError,
  PRIVATE_TASK_DELIVERY_BODY,
  PRIVATE_TASK_DELIVERY_TITLE,
  createPrivateOperatingTaskDelivery,
  listPrivateOperatingTaskDeliveries,
  privateTaskDeliveryId,
} from "./private-delivery";
import { routeAuthorizedOperatingJob } from "./review-routing";
import { invokeLeasedOperatingTool, operatingExecutionIdempotencyKey } from "./tool-dispatch";
import type { ExternalToolResult, OperatingToolAdapter } from "./types";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";
const enabled = { env: { OPERATING_JOBS_ENABLED: "true" } };
const providerName = "planner";
const workerId = "worker-a:1";
const secretMarker = "sk-delivery-secret-marker";
const plan = {
  summary: "Prepare a proposal only",
  steps: ["Review the objective before any external action"],
  proposedAction: "Prepare a proposal only",
  nextAction: "Wait for authorization",
};

function assertLocalTestUrl(url: string): void {
  const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("private delivery tests refuse non-local databases");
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
    payload: { metrics: { score: 88 }, attributes: { client_round_id: "round-001" } },
    units: { score: "points" },
  };
}

describe.skipIf(!databaseUrl)("private operating delivery on disposable postgres", () => {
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
        await db.delete(athleteDeliveryItems).where(inArray(athleteDeliveryItems.athleteId, athleteIds));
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

  async function seedUser(label: string, role: "athlete" | "guardian" | "admin" = "athlete") {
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

  async function preparedJob(label: string, stage: "held" | "applied" | "completed" = "completed") {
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
      permissionScope: defaultScopeForRelationship("athlete_self"),
    });
    const queued = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: owner.id,
        objective: `Deliver ${label} ${secretMarker}`,
        taskType: "baseline_measurement",
        idempotencyKey: `deliver-${randomUUID()}`,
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
    await routeAuthorizedOperatingJob(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    const lease = await claimNextExecutableOperatingJob(db, { workerId }, enabled);
    expect(lease?.jobId).toBe(queued.id);
    const key = operatingExecutionIdempotencyKey({
      jobId: queued.id,
      taskType: "baseline_measurement",
      planHash: expectedPlanHash,
      proposalVersion: recorded.proposalVersion,
    });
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
      {
        jobId: queued.id,
        athleteId: athlete.id,
        result: gamespeedResult(key, externalAthleteId, eventId),
      },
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
      await applySourceAttestedOperatingEvidence(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    }
    if (stage === "completed") {
      await completeEvidenceBackedOperatingJob(db, { jobId: queued.id, athleteId: athlete.id }, enabled);
    }
    return { owner, athlete, consent, jobId: queued.id, externalAthleteId };
  }

  async function storedJob(jobId: string) {
    const [job] = await db.select().from(operatingJobs).where(eq(operatingJobs.id, jobId));
    return job;
  }

  async function receiptsFor(jobId: string) {
    return db.select().from(evidenceReceipts).where(eq(evidenceReceipts.jobId, jobId));
  }

  async function deliveriesFor(jobId: string) {
    return db.select().from(athleteDeliveryItems).where(eq(athleteDeliveryItems.jobId, jobId));
  }

  function deliveryEvents(events: { fromState: string | null; toState: string; detail: unknown }[]) {
    return events.filter((event) => {
      const detail = event.detail;
      return (
        event.fromState === "completed" &&
        event.toState === "completed" &&
        !!detail &&
        typeof detail === "object" &&
        (detail as { event?: string }).event === "private_task_delivery_created"
      );
    });
  }

  async function eventsFor(jobId: string) {
    return db.select().from(operatingJobEvents).where(eq(operatingJobEvents.jobId, jobId));
  }

  async function effects(athleteId: string) {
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
      .select({ id: athleteExternalIdentities.id })
      .from(athleteExternalIdentities)
      .where(eq(athleteExternalIdentities.athleteId, athleteId));
    return {
      reports: reports.length,
      snapshots: snapshots.length,
      briefs: briefs.length,
      graph: graph.length,
      identities: identities.length,
    };
  }

  function rejection(error: unknown) {
    return {
      code: error instanceof OperatingPrivateDeliveryError ? error.code : "other",
      message: error instanceof Error ? error.message : "",
    };
  }

  async function deliver(jobId: string, athleteId: string) {
    return createPrivateOperatingTaskDelivery(db, { jobId, athleteId }, enabled);
  }

  it("creates one private task_completion item for a completed job", async () => {
    const prepared = await preparedJob("deliver-one");
    const before = await storedJob(prepared.jobId);
    const beforeEffects = await effects(prepared.athlete.id);
    const receipt = (await receiptsFor(prepared.jobId))[0];
    const created = await deliver(prepared.jobId, prepared.athlete.id);
    const after = await storedJob(prepared.jobId);
    const rows = await deliveriesFor(prepared.jobId);
    const events = deliveryEvents(await eventsFor(prepared.jobId));
    expect(created.replayed).toBe(false);
    expect(created.id).toBe(privateTaskDeliveryId(prepared.jobId));
    expect(created.kind).toBe("task_completion");
    expect(created.title).toBe(PRIVATE_TASK_DELIVERY_TITLE);
    expect(created.body).toBe(PRIVATE_TASK_DELIVERY_BODY);
    expect(created.evidenceIds).toEqual([receipt?.id]);
    expect(created.sourceSystem).toBe("gamespeed");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(created.id);
    expect(events).toHaveLength(1);
    expect(Object.keys(events[0]?.detail ?? {}).sort()).toEqual([
      "deliveryId",
      "event",
      "receiptId",
      "sourceSystem",
    ]);
    expect(events[0]?.detail).toMatchObject({
      event: "private_task_delivery_created",
      deliveryId: created.id,
      receiptId: receipt?.id,
      sourceSystem: "gamespeed",
    });
    const serialized = JSON.stringify({ created, detail: events[0]?.detail });
    expect(serialized).not.toContain(secretMarker);
    expect(serialized).not.toContain(plan.summary);
    expect(serialized).not.toContain(prepared.externalAthleteId);
    expect(after?.state).toBe("completed");
    expect(after?.updatedAt?.getTime()).toBe(before?.updatedAt?.getTime());
    expect(after?.evidenceIds).toEqual(before?.evidenceIds);
    expect(receipt?.verificationStatus).toBe("source_attested");
    expect(await effects(prepared.athlete.id)).toEqual(beforeEffects);
  });

  it("replays an exact delivery without a second event", async () => {
    const prepared = await preparedJob("deliver-replay");
    const first = await deliver(prepared.jobId, prepared.athlete.id);
    const before = await storedJob(prepared.jobId);
    const eventCount = (await eventsFor(prepared.jobId)).length;
    const second = await deliver(prepared.jobId, prepared.athlete.id);
    const after = await storedJob(prepared.jobId);
    expect(second.replayed).toBe(true);
    expect(second.id).toBe(first.id);
    expect(second.evidenceIds).toEqual(first.evidenceIds);
    expect(await deliveriesFor(prepared.jobId)).toHaveLength(1);
    expect(deliveryEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    expect(await eventsFor(prepared.jobId)).toHaveLength(eventCount);
    expect(after?.updatedAt?.getTime()).toBe(before?.updatedAt?.getTime());
    expect(after?.state).toBe("completed");
  });

  it("resolves concurrent delivery to one item and one event", async () => {
    const prepared = await preparedJob("deliver-concurrent");
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    try {
      const [first, second] = await Promise.all([
        createPrivateOperatingTaskDelivery(
          drizzle(leftClient, { schema }),
          { jobId: prepared.jobId, athleteId: prepared.athlete.id },
          enabled,
        ),
        createPrivateOperatingTaskDelivery(
          drizzle(rightClient, { schema }),
          { jobId: prepared.jobId, athleteId: prepared.athlete.id },
          enabled,
        ),
      ]);
      expect([first.replayed, second.replayed].sort()).toEqual([false, true]);
      expect(first.id).toBe(second.id);
      expect(await deliveriesFor(prepared.jobId)).toHaveLength(1);
      expect(deliveryEvents(await eventsFor(prepared.jobId))).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });

  it("does not deliver for the wrong athlete, unfinished evidence, or a broken binding", async () => {
    const prepared = await preparedJob("deliver-wrong-athlete");
    const stranger = await seedUser("deliver-stranger");
    const [otherAthlete] = await db
      .insert(athletes)
      .values({ userId: stranger.id, gradYear: 2028, displayName: "stranger" })
      .returning();
    const wrongAthlete = await deliver(prepared.jobId, otherAthlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(wrongAthlete).toMatchObject({ code: "not_found" });
    expect(await deliveriesFor(prepared.jobId)).toHaveLength(0);

    const held = await preparedJob("deliver-held", "held");
    const heldError = await deliver(held.jobId, held.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(heldError).toMatchObject({ code: "delivery_rejected" });
    expect((await storedJob(held.jobId))?.state).toBe("waiting_external");
    expect(await deliveriesFor(held.jobId)).toHaveLength(0);

    const applied = await preparedJob("deliver-unfinished", "applied");
    const appliedError = await deliver(applied.jobId, applied.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(appliedError).toMatchObject({ code: "delivery_rejected" });
    expect(await deliveriesFor(applied.jobId)).toHaveLength(0);

    const tampered = await preparedJob("deliver-tamper");
    const [report] = await db.select().from(appReports).where(eq(appReports.athleteId, tampered.athlete.id));
    await db.update(appReports).set({ payload: { metrics: { score: 1 } } }).where(eq(appReports.id, report!.id));
    const tamperError = await deliver(tampered.jobId, tampered.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(tamperError).toMatchObject({ code: "delivery_rejected" });
    expect(await deliveriesFor(tampered.jobId)).toHaveLength(0);
    expect((await storedJob(tampered.jobId))?.state).toBe("completed");
  });

  it("blocks a new delivery when owner access or consent is revoked", async () => {
    const ownerRevoked = await preparedJob("deliver-owner-revoked");
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(athleteUserRelationships.userId, ownerRevoked.owner.id));
    const ownerError = await deliver(ownerRevoked.jobId, ownerRevoked.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(ownerError).toMatchObject({ code: "unauthorized_athlete" });
    expect(ownerError?.message).not.toContain(secretMarker);

    const consentRevoked = await preparedJob("deliver-consent-revoked");
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consentRevoked.consent.id));
    const consentError = await deliver(consentRevoked.jobId, consentRevoked.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    expect(consentError).toMatchObject({ code: "consent_inactive" });
    expect(await deliveriesFor(ownerRevoked.jobId)).toHaveLength(0);
    expect(await deliveriesFor(consentRevoked.jobId)).toHaveLength(0);
  });

  it("rejects a deterministic id whose stored content does not match", async () => {
    const prepared = await preparedJob("deliver-conflict");
    await db.insert(athleteDeliveryItems).values({
      id: privateTaskDeliveryId(prepared.jobId),
      athleteId: prepared.athlete.id,
      jobId: prepared.jobId,
      kind: "task_completion",
      title: "Different title",
      body: PRIVATE_TASK_DELIVERY_BODY,
      evidenceIds: [randomUUID()],
      sourceSystem: "gamespeed",
    });
    const error = await deliver(prepared.jobId, prepared.athlete.id).then(
      () => null,
      (caught: unknown) => rejection(caught),
    );
    const rows = await deliveriesFor(prepared.jobId);
    expect(error).toMatchObject({ code: "delivery_conflict" });
    expect(error?.message).not.toContain(secretMarker);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.title).toBe("Different title");
    expect(deliveryEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
    expect((await storedJob(prepared.jobId))?.state).toBe("completed");
  });

  it("rolls back the delivery when the audit event fails", async () => {
    const prepared = await preparedJob("deliver-event-fail");
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2kc2_fail_delivery_event()
      RETURNS trigger AS $$
      BEGIN
        IF NEW.detail->>'event' = 'private_task_delivery_created' THEN
          RAISE EXCEPTION 'phase2kc2 delivery event failed';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2kc2_fail_delivery_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2kc2_fail_delivery_event()
    `);
    try {
      const error = await deliver(prepared.jobId, prepared.athlete.id).then(
        () => null,
        (caught: unknown) => rejection(caught),
      );
      expect(error).toMatchObject({ code: "delivery_failed" });
      expect(await deliveriesFor(prepared.jobId)).toHaveLength(0);
      expect(deliveryEvents(await eventsFor(prepared.jobId))).toHaveLength(0);
      expect((await storedJob(prepared.jobId))?.state).toBe("completed");
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2kc2_fail_delivery_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2kc2_fail_delivery_event()`);
    }
  });

  it("shows the item only to an athlete or guardian with family scope", async () => {
    const prepared = await preparedJob("deliver-read");
    const created = await deliver(prepared.jobId, prepared.athlete.id);
    const guardian = await seedUser("deliver-guardian", "guardian");
    const coach = await seedUser("deliver-coach");
    const trainer = await seedUser("deliver-trainer");
    const operator = await seedUser("deliver-operator", "admin");
    const outsider = await seedUser("deliver-outsider", "admin");
    const otherOwner = await seedUser("deliver-other-owner");
    const [otherAthlete] = await db
      .insert(athletes)
      .values({ userId: otherOwner.id, gradYear: 2029, displayName: "other" })
      .returning();
    await db.insert(athleteUserRelationships).values([
      {
        athleteId: prepared.athlete.id,
        userId: guardian.id,
        relationshipType: "guardian",
        status: "active",
        acceptedAt: new Date(),
        permissionScope: defaultScopeForRelationship("guardian"),
      },
      {
        athleteId: prepared.athlete.id,
        userId: coach.id,
        relationshipType: "coach",
        status: "active",
        acceptedAt: new Date(),
        permissionScope: defaultScopeForRelationship("coach"),
      },
      {
        athleteId: prepared.athlete.id,
        userId: trainer.id,
        relationshipType: "trainer",
        status: "active",
        acceptedAt: new Date(),
        permissionScope: defaultScopeForRelationship("trainer"),
      },
      {
        athleteId: prepared.athlete.id,
        userId: operator.id,
        relationshipType: "authorized_operator",
        status: "active",
        acceptedAt: new Date(),
        permissionScope: defaultScopeForRelationship("authorized_operator"),
      },
      {
        athleteId: otherAthlete.id,
        userId: otherOwner.id,
        relationshipType: "athlete_self",
        status: "active",
        acceptedAt: new Date(),
        permissionScope: defaultScopeForRelationship("athlete_self"),
      },
      {
        athleteId: otherAthlete.id,
        userId: guardian.id,
        relationshipType: "guardian",
        status: "active",
        acceptedAt: new Date(),
        permissionScope: defaultScopeForRelationship("guardian"),
      },
    ]);

    const asSelf = await listPrivateOperatingTaskDeliveries(db, {
      athleteId: prepared.athlete.id,
      actorUserId: prepared.owner.id,
    });
    const asGuardian = await listPrivateOperatingTaskDeliveries(db, {
      athleteId: prepared.athlete.id,
      actorUserId: guardian.id,
    });
    expect(asSelf).toEqual([
      {
        id: created.id,
        athleteId: prepared.athlete.id,
        jobId: prepared.jobId,
        kind: "task_completion",
        title: PRIVATE_TASK_DELIVERY_TITLE,
        body: PRIVATE_TASK_DELIVERY_BODY,
        evidenceIds: created.evidenceIds,
        sourceSystem: "gamespeed",
      },
    ]);
    expect(asGuardian).toEqual(asSelf);

    for (const actorUserId of [coach.id, trainer.id, operator.id, outsider.id]) {
      const hidden = await listPrivateOperatingTaskDeliveries(db, {
        athleteId: prepared.athlete.id,
        actorUserId,
      });
      expect(hidden).toEqual([]);
    }
    const crossAthlete = await listPrivateOperatingTaskDeliveries(db, {
      athleteId: prepared.athlete.id,
      actorUserId: otherOwner.id,
    });
    const guardianOnOtherAthlete = await listPrivateOperatingTaskDeliveries(db, {
      athleteId: otherAthlete.id,
      actorUserId: guardian.id,
    });
    expect(crossAthlete).toEqual([]);
    expect(guardianOnOtherAthlete).toEqual([]);

    await db
      .update(athleteUserRelationships)
      .set({ permissionScope: { read: ["coach_relevant"], write: [] } })
      .where(eq(athleteUserRelationships.userId, guardian.id));
    expect(
      await listPrivateOperatingTaskDeliveries(db, {
        athleteId: prepared.athlete.id,
        actorUserId: guardian.id,
      }),
    ).toEqual([]);

    await db
      .update(athleteUserRelationships)
      .set({
        permissionScope: defaultScopeForRelationship("guardian"),
        status: "revoked",
        revokedAt: new Date(),
      })
      .where(eq(athleteUserRelationships.userId, guardian.id));
    expect(
      await listPrivateOperatingTaskDeliveries(db, {
        athleteId: prepared.athlete.id,
        actorUserId: prepared.owner.id,
      }),
    ).toEqual(asSelf);

    await db.update(users).set({ accountStatus: "disabled" }).where(eq(users.id, prepared.owner.id));
    expect(
      await listPrivateOperatingTaskDeliveries(db, {
        athleteId: prepared.athlete.id,
        actorUserId: prepared.owner.id,
      }),
    ).toEqual([]);

    await db.update(users).set({ accountStatus: "active" }).where(eq(users.id, prepared.owner.id));
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, prepared.consent.id));
    expect(
      await listPrivateOperatingTaskDeliveries(db, {
        athleteId: prepared.athlete.id,
        actorUserId: prepared.owner.id,
      }),
    ).toEqual([]);
    expect(await deliveriesFor(prepared.jobId)).toHaveLength(1);
    expect((await storedJob(prepared.jobId))?.state).toBe("completed");
  });
});
