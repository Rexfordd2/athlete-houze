import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { athletes, operatingConsents, operatingJobEvents, operatingJobs, users } from "@/db/schema";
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
    expect(source).toContain("WITH inserted_job");
    expect(source).toContain("inserted_event");
    expect(source).toContain("ON CONFLICT (athlete_id, idempotency_key) DO NOTHING");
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
      await db.delete(athletes).where(eq(athletes.userId, createdUserIds[0]!));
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
});
