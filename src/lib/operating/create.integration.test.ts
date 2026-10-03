import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { and, eq, inArray, or } from "drizzle-orm";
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
import { createOperatingJob, OperatingCreateError } from "./create";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";

function assertLocalTestUrl(url: string): void {
  const host = new URL(url.replace(/^postgresql:/i, "http:")).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("operating create tests refuse non-local databases");
  }
}

describe("createOperatingJob statement shape", () => {
  it("uses one SQL statement and does not call db.transaction", () => {
    const source = readFileSync(new URL("./create.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).toContain("authorized_actor");
    expect(source).toContain("active_consent AS MATERIALIZED");
    expect(source).toContain("FOR UPDATE");
    expect(source).toContain("inserted_job AS (");
    expect(source).toContain("inserted_event");
    expect(source).toContain("ON CONFLICT (athlete_id, idempotency_key) DO NOTHING");
    const sameCreationSource = source.slice(
      source.indexOf("function sameCreation"),
      source.indexOf("function errorChain"),
    );
    expect(sameCreationSource).not.toContain("correlation");
  });
});

describe.skipIf(!databaseUrl)("createOperatingJob on disposable postgres", () => {
  const sqlClient = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sqlClient, { schema });
  const enabled = { env: { OPERATING_JOBS_ENABLED: "true" } };
  const createdUserIds: string[] = [];

  beforeAll(async () => {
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

  async function seedAthlete(
    label: string,
    relationship: "active" | "revoked" | "none" = "active",
  ) {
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
    if (relationship !== "none") {
      await db.insert(athleteUserRelationships).values({
        athleteId: athlete.id,
        userId: user.id,
        relationshipType: "athlete_self",
        status: relationship,
        acceptedAt: relationship === "active" ? new Date() : null,
        revokedAt: relationship === "revoked" ? new Date() : null,
      });
    }
    return { user, athlete, consent };
  }

  async function jobBundle(idempotencyKey: string) {
    const jobs = await db
      .select()
      .from(operatingJobs)
      .where(eq(operatingJobs.idempotencyKey, idempotencyKey));
    const events =
      jobs.length === 0
        ? []
        : await db
            .select()
            .from(operatingJobEvents)
            .where(eq(operatingJobEvents.jobId, jobs[0]!.id));
    return { jobs, events };
  }

  async function athleteEventCount(athleteId: string) {
    const events = await db
      .select({ id: operatingJobEvents.id })
      .from(operatingJobEvents)
      .where(eq(operatingJobEvents.athleteId, athleteId));
    return events.length;
  }

  it("creates a queued baseline job and one matching event", async () => {
    const { user, athlete, consent } = await seedAthlete("baseline");
    const correlationId = randomUUID();
    const job = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Record a baseline",
        taskType: "baseline_measurement",
        idempotencyKey: `baseline-${randomUUID()}`,
        consentId: consent.id,
        correlationId,
      },
      enabled,
    );
    const bundle = await jobBundle(job.idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(job.state).toBe("queued");
    expect(job.authorizationPolicy).toBe("internal_safe");
    expect(job.correlationId).toBe(correlationId);
    expect(bundle.events).toHaveLength(1);
    expect(bundle.events[0]?.fromState).toBeNull();
    expect(bundle.events[0]?.toState).toBe("queued");
    expect(bundle.events[0]?.athleteId).toBe(athlete.id);
    expect(bundle.events[0]?.correlationId).toBe(correlationId);
  });

  it("queues a human-review task without authorizing it", async () => {
    const { user, athlete, consent } = await seedAthlete("review");
    const job = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Draft a message",
        taskType: "outbound_communication",
        idempotencyKey: `review-${randomUUID()}`,
        consentId: consent.id,
      },
      enabled,
    );
    expect(job.state).toBe("queued");
    expect(job.authorizationPolicy).toBe("human_review_required");
  });

  it("fails closed for an unknown task type", async () => {
    const { user, athlete, consent } = await seedAthlete("unknown");
    const job = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Future work",
        taskType: "totally_unknown_future_action",
        idempotencyKey: `unknown-${randomUUID()}`,
        consentId: consent.id,
      },
      enabled,
    );
    expect(job.state).toBe("queued");
    expect(job.authorizationPolicy).toBe("human_review_required");
  });

  it("rejects creation when the kill switch is off", async () => {
    const { user, athlete, consent } = await seedAthlete("disabled");
    const idempotencyKey = `disabled-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Should not persist",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
        },
        { env: { OPERATING_JOBS_ENABLED: "false" } },
      ),
    ).rejects.toMatchObject({ code: "disabled" });
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(0);
    expect(bundle.events).toHaveLength(0);
  });

  it("rejects a missing consent", async () => {
    const { user, athlete } = await seedAthlete("missing-consent");
    const idempotencyKey = `missing-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "No consent",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: randomUUID(),
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "consent_inactive" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
  });

  it("rejects a revoked consent", async () => {
    const { user, athlete } = await seedAthlete("revoked");
    const [revoked] = await db
      .insert(operatingConsents)
      .values({
        athleteId: athlete.id,
        userId: user.id,
        scope: "operating_jobs",
        status: "revoked",
        grantedAt: new Date(),
        revokedAt: new Date(),
      })
      .returning();
    const idempotencyKey = `revoked-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Revoked",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: revoked.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "consent_inactive" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
  });

  it("rejects consent that belongs to another athlete", async () => {
    const owner = await seedAthlete("consent-owner");
    const other = await seedAthlete("consent-other");
    const idempotencyKey = `wrong-athlete-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: other.athlete.id,
          userId: other.user.id,
          objective: "Wrong athlete",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: owner.consent.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "consent_inactive" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
  });

  it("replays the original job and correlation id", async () => {
    const { user, athlete, consent } = await seedAthlete("replay");
    const idempotencyKey = `replay-${randomUUID()}`;
    const request = {
      athleteId: athlete.id,
      userId: user.id,
      objective: "Same request",
      taskType: "baseline_measurement",
      idempotencyKey,
      consentId: consent.id,
      correlationId: randomUUID(),
    };
    const first = await createOperatingJob(db, request, enabled);
    const second = await createOperatingJob(
      db,
      { ...request, correlationId: randomUUID() },
      enabled,
    );
    const bundle = await jobBundle(idempotencyKey);
    expect(second.id).toBe(first.id);
    expect(second.correlationId).toBe(first.correlationId);
    expect(second.correlationId).toBe(request.correlationId);
    expect(second.createdAt).toEqual(first.createdAt);
    expect(second.inputRef).toEqual(first.inputRef);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.events).toHaveLength(1);
  });

  it("rejects a reused key when the objective changes", async () => {
    const { user, athlete, consent } = await seedAthlete("collision");
    const idempotencyKey = `collision-${randomUUID()}`;
    const first = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Original",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
      },
      enabled,
    );
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Different",
          taskType: "outbound_communication",
          idempotencyKey,
          consentId: consent.id,
        },
        enabled,
      ),
    ).rejects.toBeInstanceOf(OperatingCreateError);
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.jobs[0]?.objective).toBe("Original");
    expect(bundle.jobs[0]?.id).toBe(first.id);
    expect(bundle.events).toHaveLength(1);
  });

  it("allows the same idempotency key for a different athlete", async () => {
    const firstAthlete = await seedAthlete("athlete-a");
    const secondAthlete = await seedAthlete("athlete-b");
    const idempotencyKey = `shared-${randomUUID()}`;
    const first = await createOperatingJob(
      db,
      {
        athleteId: firstAthlete.athlete.id,
        userId: firstAthlete.user.id,
        objective: "A",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: firstAthlete.consent.id,
      },
      enabled,
    );
    const second = await createOperatingJob(
      db,
      {
        athleteId: secondAthlete.athlete.id,
        userId: secondAthlete.user.id,
        objective: "B",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: secondAthlete.consent.id,
      },
      enabled,
    );
    expect(second.id).not.toBe(first.id);
    const rows = await db
      .select()
      .from(operatingJobs)
      .where(eq(operatingJobs.idempotencyKey, idempotencyKey));
    expect(rows).toHaveLength(2);
  });

  it("persists only redacted input", async () => {
    const { user, athlete, consent } = await seedAthlete("secrets");
    const secret = "sk-test-secret-value-123456";
    const bearer = "Bearer abc.def-token";
    const nested = "sk-test-another-secret-1234";
    const job = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Store a profile note",
        taskType: "baseline_measurement",
        idempotencyKey: `secret-${randomUUID()}`,
        consentId: consent.id,
        input: {
          profile: { note: "safe", apiKey: secret },
          authorization: bearer,
          values: ["safe", nested],
        },
      },
      enabled,
    );
    const [stored] = await db
      .select({ inputRef: operatingJobs.inputRef })
      .from(operatingJobs)
      .where(eq(operatingJobs.id, job.id));
    const serialized = JSON.stringify(stored?.inputRef);
    expect(serialized).toContain("safe");
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain(bearer);
    expect(serialized).not.toContain(nested);
    expect(serialized).toContain("[redacted]");
    const [event] = await db
      .select()
      .from(operatingJobEvents)
      .where(eq(operatingJobEvents.jobId, job.id));
    expect(JSON.stringify(event?.detail)).not.toContain(secret);
  });

  it("does not leave a job when the parent does not exist", async () => {
    const { user, athlete, consent } = await seedAthlete("parent");
    const idempotencyKey = `parent-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Child",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
          parentJobId: randomUUID(),
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "parent_missing" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
  });

  it("rolls back the job when the initial event insert fails", async () => {
    const { user, athlete, consent } = await seedAthlete("atomic");
    const idempotencyKey = `atomic-${randomUUID()}`;
    await sqlClient.unsafe(`
      CREATE OR REPLACE FUNCTION operating_phase2d_fail_event() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'phase2d forced event failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await sqlClient.unsafe(`
      CREATE TRIGGER operating_phase2d_fail_event
      BEFORE INSERT ON operating_job_events
      FOR EACH ROW EXECUTE FUNCTION operating_phase2d_fail_event();
    `);
    try {
      await expect(
        createOperatingJob(
          db,
          {
            athleteId: athlete.id,
            userId: user.id,
            objective: "Atomic",
            taskType: "baseline_measurement",
            idempotencyKey,
            consentId: consent.id,
          },
          enabled,
        ),
      ).rejects.toBeInstanceOf(OperatingCreateError);
      const jobs = await db
        .select()
        .from(operatingJobs)
        .where(
          and(
            eq(operatingJobs.athleteId, athlete.id),
            eq(operatingJobs.idempotencyKey, idempotencyKey),
          ),
        );
      expect(jobs).toHaveLength(0);
    } finally {
      await sqlClient.unsafe(`DROP TRIGGER IF EXISTS operating_phase2d_fail_event ON operating_job_events`);
      await sqlClient.unsafe(`DROP FUNCTION IF EXISTS operating_phase2d_fail_event()`);
    }
  });

  it("rejects creation when the user has no active athlete relationship", async () => {
    const { user, athlete, consent } = await seedAthlete("no-relationship", "none");
    const idempotencyKey = `no-rel-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "No relationship",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "unauthorized_athlete" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
    expect(await athleteEventCount(athlete.id)).toBe(0);
  });

  it("rejects creation when the athlete relationship is revoked", async () => {
    const { user, athlete, consent } = await seedAthlete("revoked-relationship", "revoked");
    const idempotencyKey = `revoked-rel-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Revoked relationship",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "unauthorized_athlete" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
    expect(await athleteEventCount(athlete.id)).toBe(0);
  });

  it("rejects creation by a user who has no relationship to the athlete", async () => {
    const owner = await seedAthlete("relationship-owner");
    const stranger = await seedUser("relationship-stranger");
    const idempotencyKey = `wrong-user-${randomUUID()}`;
    const error = await createOperatingJob(
      db,
      {
        athleteId: owner.athlete.id,
        userId: stranger.id,
        objective: "Wrong user",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: owner.consent.id,
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toMatchObject({ code: "unauthorized_athlete" });
    expect(error).toBeInstanceOf(OperatingCreateError);
    if (error instanceof Error) {
      expect(error.message).not.toContain(owner.user.id);
      expect(error.message).not.toContain(owner.athlete.id);
    }
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
    expect(await athleteEventCount(owner.athlete.id)).toBe(0);
  });

  it("rejects consent that belongs to a different user on the same athlete", async () => {
    const owner = await seedAthlete("consent-user-owner");
    const other = await seedUser("consent-user-other");
    await db.insert(athleteUserRelationships).values({
      athleteId: owner.athlete.id,
      userId: other.id,
      relationshipType: "coach",
      status: "active",
      acceptedAt: new Date(),
    });
    const idempotencyKey = `wrong-consent-user-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: owner.athlete.id,
          userId: other.id,
          objective: "Wrong consent user",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: owner.consent.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "consent_inactive" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
    expect(await athleteEventCount(owner.athlete.id)).toBe(0);
  });

  it("rejects consent whose user id is null", async () => {
    const { user, athlete } = await seedAthlete("null-consent-user");
    const [consent] = await db
      .insert(operatingConsents)
      .values({
        athleteId: athlete.id,
        scope: "operating_jobs",
        status: "active",
        grantedAt: new Date(),
      })
      .returning();
    const idempotencyKey = `null-consent-${randomUUID()}`;
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Null consent user",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "consent_inactive" });
    expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
    expect(await athleteEventCount(athlete.id)).toBe(0);
  });

  it("rejects a reused key when only the objective changes", async () => {
    const { user, athlete, consent } = await seedAthlete("objective-only");
    const idempotencyKey = `objective-${randomUUID()}`;
    const first = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Original objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
      },
      enabled,
    );
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Changed objective",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "idempotency_conflict" });
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.jobs[0]?.id).toBe(first.id);
    expect(bundle.jobs[0]?.objective).toBe("Original objective");
    expect(bundle.events).toHaveLength(1);
  });

  it("rejects a reused key when only the task type changes", async () => {
    const { user, athlete, consent } = await seedAthlete("task-only");
    const idempotencyKey = `task-${randomUUID()}`;
    await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Same objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
      },
      enabled,
    );
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Same objective",
          taskType: "outbound_communication",
          idempotencyKey,
          consentId: consent.id,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "idempotency_conflict" });
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs[0]?.taskType).toBe("baseline_measurement");
    expect(bundle.events).toHaveLength(1);
  });

  it("rejects a reused key when the redacted input changes", async () => {
    const { user, athlete, consent } = await seedAthlete("input-change");
    const idempotencyKey = `input-${randomUUID()}`;
    const first = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Same objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
        input: { note: "one" },
      },
      enabled,
    );
    const secret = "sk-test-input-change-secret";
    const error = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Same objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
        input: { note: "two", apiKey: secret },
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toMatchObject({ code: "idempotency_conflict" });
    if (error instanceof Error) expect(error.message).not.toContain(secret);
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.jobs[0]?.id).toBe(first.id);
    expect(bundle.jobs[0]?.inputRef).toEqual({ note: "one" });
    expect(JSON.stringify(bundle.jobs[0]?.inputRef)).not.toContain(secret);
    expect(bundle.events).toHaveLength(1);
  });

  it("rejects a reused key when the provider changes", async () => {
    const { user, athlete, consent } = await seedAthlete("provider-change");
    const idempotencyKey = `provider-${randomUUID()}`;
    const first = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Same objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
        provider: "alpha",
      },
      enabled,
    );
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Same objective",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
          provider: "beta",
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "idempotency_conflict" });
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs[0]?.id).toBe(first.id);
    expect(bundle.jobs[0]?.provider).toBe("alpha");
    expect(bundle.events).toHaveLength(1);
  });

  it("rejects a reused key when maxAttempts changes", async () => {
    const { user, athlete, consent } = await seedAthlete("attempts-change");
    const idempotencyKey = `attempts-${randomUUID()}`;
    const first = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Same objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
        maxAttempts: 3,
      },
      enabled,
    );
    await expect(
      createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Same objective",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
          maxAttempts: 5,
        },
        enabled,
      ),
    ).rejects.toMatchObject({ code: "idempotency_conflict" });
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs[0]?.id).toBe(first.id);
    expect(bundle.jobs[0]?.maxAttempts).toBe(3);
    expect(bundle.events).toHaveLength(1);
  });

  it("replays equivalent redacted inputs without storing raw secrets", async () => {
    const { user, athlete, consent } = await seedAthlete("redacted-replay");
    const idempotencyKey = `redacted-replay-${randomUUID()}`;
    const firstSecret = "sk-test-first-secret-value";
    const secondSecret = "sk-test-second-secret-value";
    const request = {
      athleteId: athlete.id,
      userId: user.id,
      objective: "Redacted replay",
      taskType: "baseline_measurement",
      idempotencyKey,
      consentId: consent.id,
      correlationId: randomUUID(),
    };
    const first = await createOperatingJob(
      db,
      {
        ...request,
        input: { b: "safe", a: { note: "ok", apiKey: firstSecret } },
      },
      enabled,
    );
    const second = await createOperatingJob(
      db,
      {
        ...request,
        correlationId: randomUUID(),
        input: { a: { apiKey: secondSecret, note: "ok" }, b: "safe" },
      },
      enabled,
    );
    const bundle = await jobBundle(idempotencyKey);
    expect(second.id).toBe(first.id);
    expect(second.correlationId).toBe(request.correlationId);
    expect(bundle.events).toHaveLength(1);
    const serialized = JSON.stringify(bundle.jobs[0]?.inputRef);
    expect(serialized).not.toContain(firstSecret);
    expect(serialized).not.toContain(secondSecret);
    expect(serialized).toContain("[redacted]");
    expect(bundle.jobs[0]?.inputRef).toEqual({
      a: { apiKey: "[redacted]", note: "ok" },
      b: "safe",
    });
  });

  it("does not create a job when consent revocation commits first", async () => {
    const { user, athlete, consent } = await seedAthlete("consent-race");
    const idempotencyKey = `race-${randomUUID()}`;
    const locker = postgres(databaseUrl, { max: 1 });
    const watcher = postgres(databaseUrl, { max: 1 });
    let transactionOpen = false;
    let pending: Promise<{ status: "created" } | { status: "rejected"; code: string; message: string }> | undefined;
    try {
      await locker.unsafe("BEGIN");
      transactionOpen = true;
      await locker`SELECT id FROM operating_consents WHERE id = ${consent.id}::uuid FOR UPDATE`;
      pending = createOperatingJob(
        db,
        {
          athleteId: athlete.id,
          userId: user.id,
          objective: "Race",
          taskType: "baseline_measurement",
          idempotencyKey,
          consentId: consent.id,
        },
        enabled,
      ).then(
        () => ({ status: "created" as const }),
        (error: unknown) => ({
          status: "rejected" as const,
          code: error instanceof OperatingCreateError ? error.code : "other",
          message: error instanceof Error ? error.message : "",
        }),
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
            AND query ILIKE '%active_consent%'
            AND query ILIKE '%FOR UPDATE%'
        `;
        if (rows.some((row) => row.wait_event_type === "Lock")) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      if (!blocked) {
        throw new Error("creator did not block on the consent lock");
      }
      await locker`
        UPDATE operating_consents
        SET status = 'revoked', revoked_at = now(), updated_at = now()
        WHERE id = ${consent.id}::uuid
      `;
      await locker.unsafe("COMMIT");
      transactionOpen = false;
      const outcome = await pending;
      expect(outcome).toMatchObject({ status: "rejected", code: "consent_inactive" });
      if (outcome.status === "rejected") {
        expect(outcome.message).not.toContain("SELECT");
        expect(outcome.message).not.toContain(consent.id);
      }
      expect((await jobBundle(idempotencyKey)).jobs).toHaveLength(0);
      expect(await athleteEventCount(athlete.id)).toBe(0);
      const [stored] = await db
        .select({ status: operatingConsents.status })
        .from(operatingConsents)
        .where(eq(operatingConsents.id, consent.id));
      expect(stored?.status).toBe("revoked");
    } finally {
      if (transactionOpen) await locker.unsafe("ROLLBACK");
      await pending?.catch(() => undefined);
      await locker.end();
      await watcher.end();
    }
  });

  it("keeps a job that committed before a later consent revocation", async () => {
    const { user, athlete, consent } = await seedAthlete("create-then-revoke");
    const idempotencyKey = `create-first-${randomUUID()}`;
    const job = await createOperatingJob(
      db,
      {
        athleteId: athlete.id,
        userId: user.id,
        objective: "Created first",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: consent.id,
      },
      enabled,
    );
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consent.id));
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.jobs[0]?.id).toBe(job.id);
    expect(bundle.events).toHaveLength(1);
  });

  it("rejects an exact replay after the operating consent is revoked", async () => {
    const { user, athlete, consent } = await seedAthlete("replay-revoked-consent");
    const idempotencyKey = `replay-consent-${randomUUID()}`;
    const request = {
      athleteId: athlete.id,
      userId: user.id,
      objective: "Replay after consent revoke",
      taskType: "baseline_measurement",
      idempotencyKey,
      consentId: consent.id,
      input: { note: "stable" },
    };
    const created = await createOperatingJob(db, request, enabled);
    await db
      .update(operatingConsents)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(eq(operatingConsents.id, consent.id));
    const replay = await createOperatingJob(db, request, enabled).then(
      () => ({ returned: true as const, code: "" }),
      (caught: unknown) => ({
        returned: false as const,
        code: caught instanceof OperatingCreateError ? caught.code : "other",
      }),
    );
    expect(replay).toEqual({ returned: false, code: "consent_inactive" });
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.jobs[0]?.id).toBe(created.id);
    expect(bundle.jobs[0]?.createdAt).toEqual(created.createdAt);
    expect(bundle.jobs[0]?.correlationId).toBe(created.correlationId);
    expect(bundle.events).toHaveLength(1);
  });

  it("rejects an exact replay after the athlete relationship is revoked", async () => {
    const { user, athlete, consent } = await seedAthlete("replay-revoked-relationship");
    const idempotencyKey = `replay-rel-${randomUUID()}`;
    const request = {
      athleteId: athlete.id,
      userId: user.id,
      objective: "Replay after relationship revoke",
      taskType: "baseline_measurement",
      idempotencyKey,
      consentId: consent.id,
      input: { note: "stable" },
    };
    const created = await createOperatingJob(db, request, enabled);
    await db
      .update(athleteUserRelationships)
      .set({ status: "revoked", revokedAt: new Date() })
      .where(
        and(
          eq(athleteUserRelationships.athleteId, athlete.id),
          eq(athleteUserRelationships.userId, user.id),
        ),
      );
    const replay = await createOperatingJob(db, request, enabled).then(
      () => ({ returned: true as const, code: "" }),
      (caught: unknown) => ({
        returned: false as const,
        code: caught instanceof OperatingCreateError ? caught.code : "other",
      }),
    );
    expect(replay).toEqual({ returned: false, code: "unauthorized_athlete" });
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.jobs[0]?.id).toBe(created.id);
    expect(bundle.jobs[0]?.createdAt).toEqual(created.createdAt);
    expect(bundle.events).toHaveLength(1);
  });

  it("does not return an existing job to a caller without an active relationship", async () => {
    const owner = await seedAthlete("replay-owner");
    const stranger = await seedUser("replay-stranger");
    const idempotencyKey = `replay-stranger-${randomUUID()}`;
    const created = await createOperatingJob(
      db,
      {
        athleteId: owner.athlete.id,
        userId: owner.user.id,
        objective: "Private objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: owner.consent.id,
        input: { note: "private" },
      },
      enabled,
    );
    const error = await createOperatingJob(
      db,
      {
        athleteId: owner.athlete.id,
        userId: stranger.id,
        objective: "Private objective",
        taskType: "baseline_measurement",
        idempotencyKey,
        consentId: owner.consent.id,
        input: { note: "private" },
      },
      enabled,
    ).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(OperatingCreateError);
    expect(error).toMatchObject({ code: "unauthorized_athlete" });
    if (error instanceof Error) {
      expect(error.message).not.toContain(created.id);
      expect(error.message).not.toContain(idempotencyKey);
      expect(error.message).not.toContain("private");
    }
    const bundle = await jobBundle(idempotencyKey);
    expect(bundle.jobs).toHaveLength(1);
    expect(bundle.events).toHaveLength(1);
  });

  it("resolves concurrent exact duplicates to one job and one event", async () => {
    const { user, athlete, consent } = await seedAthlete("concurrent-duplicate");
    const idempotencyKey = `concurrent-${randomUUID()}`;
    const correlationId = randomUUID();
    const request = {
      athleteId: athlete.id,
      userId: user.id,
      objective: "Concurrent duplicate",
      taskType: "baseline_measurement",
      idempotencyKey,
      consentId: consent.id,
      correlationId,
      input: { note: "same" },
    };
    const leftClient = postgres(databaseUrl, { max: 1 });
    const rightClient = postgres(databaseUrl, { max: 1 });
    const left = drizzle(leftClient, { schema });
    const right = drizzle(rightClient, { schema });
    try {
      const [first, second] = await Promise.all([
        createOperatingJob(left, request, enabled),
        createOperatingJob(right, request, enabled),
      ]);
      expect(first.id).toBe(second.id);
      expect(first.correlationId).toBe(correlationId);
      expect(second.correlationId).toBe(correlationId);
      const bundle = await jobBundle(idempotencyKey);
      expect(bundle.jobs).toHaveLength(1);
      expect(bundle.events).toHaveLength(1);
    } finally {
      await leftClient.end();
      await rightClient.end();
    }
  });
});
