import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "@/db/schema";
import { appReports, athletes, operatingJobs, users } from "@/db/schema";
import type { ExternalToolResult, OperatingTool } from "./types";
import {
  acceptExternalEvidence,
  approveOperatingJob,
  authorizeOperatingJob,
  claimDueJob,
  countSignalsForAthlete,
  createOperatingJob,
  editOperatingProposal,
  executeOperatingJob,
  grantOperatingConsent,
  listAthleteDelivery,
  listJobsForAthlete,
  OperatingError,
  operatingHealth,
  planOperatingJob,
  recoverStaleJobs,
  rejectOperatingJob,
  revokeOperatingConsent,
} from "./engine";

const databaseUrl = process.env.OPERATING_TEST_DATABASE_URL?.trim() ?? "";
const plan = {
  summary: "Record one synthetic practice round.",
  steps: ["Collect the round"],
  proposedAction: "Store the measurement on this athlete's graph.",
  nextAction: "Review the verified round.",
};

function roundEvidence(suffix: string): ExternalToolResult {
  return {
    status: "completed",
    sourceSystem: "gamespeed",
    externalAthleteId: `gamespeed-user-${suffix}`,
    eventType: "gamespeed.round.completed",
    eventId: `gamespeed-evt-${suffix}`,
    idempotencyKey: `gamespeed:round:${suffix}`,
    occurredAt: "2026-10-02T12:00:00.000Z",
    subject: "Synthetic practice round",
    payload: {
      metrics: { score: 81, misses: 2, accuracy: 0.9, best_streak: 6 },
      attributes: {
        client_round_id: suffix,
        operatorNotes: "private operator note must not be delivered",
        systemPrompt: "hidden prompt",
      },
    },
    units: { score: "points" },
  };
}

describe.skipIf(!databaseUrl)("durable operating jobs (disposable postgres)", () => {
  const client = postgres(databaseUrl, { max: 4 });
  const db = drizzle(client, { schema });
  let athleteA: { id: string };
  let athleteB: { id: string };
  let userA: { id: string };
  let userB: { id: string };
  let consentA: { id: string };
  let consentB: { id: string };

  beforeAll(async () => {
    process.env.OPERATING_JOBS_ENABLED = "true";
    const columns = await client<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'users' AND column_name = 'clerk_subject'
    `;
    expect(columns.map((row) => row.column_name)).toContain("clerk_subject");

    const stamp = randomUUID().slice(0, 8);
    const [createdA] = await db
      .insert(users)
      .values({
        email: `autonomy-a-${stamp}@example.test`,
        fullName: "Athlete A",
        role: "athlete",
        clerkSubject: `user_autonomy_a_${stamp}`,
      })
      .returning();
    const [createdB] = await db
      .insert(users)
      .values({
        email: `autonomy-b-${stamp}@example.test`,
        fullName: "Athlete B",
        role: "athlete",
        clerkSubject: `user_autonomy_b_${stamp}`,
      })
      .returning();
    userA = createdA;
    userB = createdB;
    const [rowA] = await db
      .insert(athletes)
      .values({
        userId: userA.id,
        gradYear: 2028,
        displayName: "Athlete A",
      })
      .returning();
    const [rowB] = await db
      .insert(athletes)
      .values({
        userId: userB.id,
        gradYear: 2028,
        displayName: "Athlete B",
      })
      .returning();
    athleteA = rowA;
    athleteB = rowB;
    consentA = await grantOperatingConsent(db, {
      athleteId: athleteA.id,
      userId: userA.id,
      scope: "gamespeed_measurement",
    });
    consentB = await grantOperatingConsent(db, {
      athleteId: athleteB.id,
      userId: userB.id,
      scope: "gamespeed_measurement",
    });
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  async function queuedJob(overrides?: {
    taskType?: string;
    maxAttempts?: number;
    idempotencyKey?: string;
    athleteId?: string;
    userId?: string;
    consentId?: string;
    input?: Record<string, unknown>;
  }) {
    return createOperatingJob(db, {
      athleteId: overrides?.athleteId ?? athleteA.id,
      userId: overrides?.userId ?? userA.id,
      objective: "Record a synthetic round",
      taskType: overrides?.taskType ?? "baseline_measurement",
      idempotencyKey: overrides?.idempotencyKey ?? `job-${randomUUID()}`,
      consentId: overrides?.consentId ?? consentA.id,
      maxAttempts: overrides?.maxAttempts,
      input: overrides?.input,
      correlationId: randomUUID(),
    });
  }

  async function authorizeBaseline(taskType = "baseline_measurement", maxAttempts = 3) {
    const job = await queuedJob({ taskType, maxAttempts });
    await planOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      plan,
      providerName: "deterministic",
    });
    return authorizeOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      actorUserId: userA.id,
    });
  }

  it("proves users.clerk_subject through the migrated schema", async () => {
    const [row] = await db
      .select({ clerkSubject: users.clerkSubject })
      .from(users)
      .where(eq(users.id, userA.id));
    expect(row.clerkSubject).toMatch(/^user_autonomy_a_/);
  });

  it("runs plan, authorization, evidence, graph, and delivery for athlete A", async () => {
    const calls: string[] = [];
    const tool: OperatingTool = async () => {
      calls.push("tool");
      return roundEvidence(`ok-${randomUUID().slice(0, 8)}`);
    };
    const authorized = await authorizeBaseline();
    const completed = await executeOperatingJob(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      tool,
    });
    expect(completed.state).toBe("completed");
    expect(calls).toEqual(["tool"]);
    const signals = await countSignalsForAthlete(db, athleteA.id);
    expect(signals.some((row) => row.source === "gamespeed")).toBe(true);
    const feed = await listAthleteDelivery(db, athleteA.id);
    expect(feed.some((item) => item.kind === "intelligence_summary")).toBe(true);
    expect(JSON.stringify(feed)).not.toContain("private operator note");
    expect(JSON.stringify(feed)).not.toContain("hidden prompt");
    const [report] = await db
      .select({ payload: appReports.payload })
      .from(appReports)
      .where(eq(appReports.athleteId, athleteA.id));
    expect(JSON.stringify(report.payload)).not.toContain("private operator note");
    const graph = completed.resultRef.graph as { sourceApps: string[] };
    expect(graph.sourceApps).toContain("gamespeed");
  });

  it("keeps athlete B from reading, pairing, or resuming athlete A", async () => {
    const job = await authorizeBaseline();
    await expect(
      authorizeOperatingJob(db, {
        jobId: job.id,
        athleteId: athleteB.id,
        actorUserId: userB.id,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      acceptExternalEvidence(db, {
        jobId: job.id,
        athleteId: athleteB.id,
        evidence: roundEvidence(`stolen-${randomUUID().slice(0, 8)}`),
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const before = await countSignalsForAthlete(db, athleteA.id);
    const jobsB = await listJobsForAthlete(db, athleteB.id);
    expect(consentB.id).toBeTruthy();
    expect(jobsB.map((row) => row.id)).not.toContain(job.id);
    expect(await listAthleteDelivery(db, athleteB.id)).toEqual([]);
    const after = await countSignalsForAthlete(db, athleteA.id);
    expect(after).toHaveLength(before.length);
  });

  it("does not duplicate graph signals when the same evidence is replayed", async () => {
    const evidence = roundEvidence(`replay-${randomUUID().slice(0, 8)}`);
    const authorized = await authorizeBaseline();
    await executeOperatingJob(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      tool: async () => evidence,
    });
    const before = await countSignalsForAthlete(db, athleteA.id);
    const again = await acceptExternalEvidence(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      evidence,
    });
    expect(again.state).toBe("completed");
    const after = await countSignalsForAthlete(db, athleteA.id);
    expect(after).toHaveLength(before.length);
  });

  it("holds out-of-order evidence until the job is waiting", async () => {
    const calls: string[] = [];
    const evidence = roundEvidence(`ooo-${randomUUID().slice(0, 8)}`);
    const authorized = await authorizeBaseline();
    const held = await acceptExternalEvidence(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      evidence,
    });
    expect(held.state).toBe("authorized");
    const completed = await executeOperatingJob(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      tool: async () => {
        calls.push("tool");
        return evidence;
      },
    });
    expect(calls).toEqual([]);
    expect(completed.state).toBe("completed");
  });

  it("cancels execution when consent is revoked", async () => {
    const job = await authorizeBaseline();
    await revokeOperatingConsent(db, {
      consentId: consentA.id,
      athleteId: athleteA.id,
    });
    const [stored] = await db
      .select()
      .from(operatingJobs)
      .where(eq(operatingJobs.id, job.id));
    expect(stored.state).toBe("cancelled");
    expect(stored.errorCode).toBe("consent_revoked");
    consentA = await grantOperatingConsent(db, {
      athleteId: athleteA.id,
      userId: userA.id,
      scope: "gamespeed_measurement",
    });
  });

  it("treats a changed plan as stale authorization", async () => {
    const calls: string[] = [];
    const authorized = await authorizeBaseline();
    await db
      .update(operatingJobs)
      .set({
        resultRef: {
          plan: { ...plan, proposedAction: "A materially different action" },
        },
      })
      .where(eq(operatingJobs.id, authorized.id));
    const stalled = await executeOperatingJob(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      tool: async () => {
        calls.push("tool");
        return roundEvidence(`stale-${randomUUID().slice(0, 8)}`);
      },
    });
    expect(stalled.state).toBe("awaiting_authorization");
    expect(stalled.errorCode).toBe("stale_authorization");
    expect(calls).toEqual([]);
  });

  it("recovers a running job after a restart and dead-letters the last attempt", async () => {
    const authorized = await authorizeBaseline("baseline_measurement", 1);
    await db
      .update(operatingJobs)
      .set({
        state: "running",
        attemptCount: 1,
        heartbeatAt: new Date(Date.now() - 60_000),
      })
      .where(eq(operatingJobs.id, authorized.id));
    const recovered = await recoverStaleJobs(db, {
      staleBefore: new Date(Date.now() - 5_000),
    });
    expect(recovered.deadLettered).toBeGreaterThan(0);
    const [stored] = await db
      .select()
      .from(operatingJobs)
      .where(eq(operatingJobs.id, authorized.id));
    expect(stored.state).toBe("failed");
    expect(stored.errorCode).toBe("dead_letter");
  });

  it("retries a failed attempt and then completes", async () => {
    let calls = 0;
    const authorized = await authorizeBaseline("baseline_measurement", 3);
    const first = await executeOperatingJob(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      tool: async () => {
        calls += 1;
        throw new Error("temporary external outage");
      },
    });
    expect(first.state).toBe("retry_scheduled");
    const second = await executeOperatingJob(db, {
      jobId: authorized.id,
      athleteId: athleteA.id,
      tool: async () => {
        calls += 1;
        return roundEvidence(`retry-${randomUUID().slice(0, 8)}`);
      },
    });
    expect(second.state).toBe("completed");
    expect(calls).toBe(2);
  });

  it("does not call an external tool for a rejected review", async () => {
    const calls: string[] = [];
    const job = await queuedJob({ taskType: "outbound_communication" });
    await planOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      plan: { ...plan, proposedAction: "Send the message" },
      providerName: "deterministic",
    });
    await authorizeOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      actorUserId: userA.id,
    });
    const gated = await executeOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      tool: async () => {
        calls.push("tool");
        return roundEvidence(`review-${randomUUID().slice(0, 8)}`);
      },
    });
    expect(gated.state).toBe("awaiting_review");
    expect(calls).toEqual([]);
    const rejected = await rejectOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      reviewerId: userA.id,
      reason: "Do not send",
    });
    expect(rejected.state).toBe("cancelled");
    expect(rejected.reviewState).toBe("rejected");
    expect(calls).toEqual([]);
  });

  it("invalidates approval when the proposal is edited", async () => {
    const calls: string[] = [];
    const job = await queuedJob({ taskType: "high_impact_recommendation" });
    await planOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      plan,
      providerName: "deterministic",
    });
    await authorizeOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      actorUserId: userA.id,
    });
    await executeOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      tool: async () => roundEvidence(`unused-${randomUUID().slice(0, 8)}`),
    });
    const approved = await approveOperatingJob(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      reviewerId: userA.id,
    });
    expect(approved.reviewState).toBe("approved");
    const edited = await editOperatingProposal(db, {
      jobId: job.id,
      athleteId: athleteA.id,
      proposedAction: "Publish a different recommendation",
    });
    expect(edited.approvedProposalHash).toBeNull();
    expect(edited.state).toBe("awaiting_review");
    await expect(
      executeOperatingJob(db, {
        jobId: job.id,
        athleteId: athleteA.id,
        tool: async () => {
          calls.push("tool");
          return roundEvidence(`edited-${randomUUID().slice(0, 8)}`);
        },
      }),
    ).rejects.toBeInstanceOf(OperatingError);
    expect(calls).toEqual([]);
  });

  it("returns the same job for a duplicate create and redacts secrets", async () => {
    const key = `idem-${randomUUID()}`;
    const first = await queuedJob({
      idempotencyKey: key,
      input: { apiKey: "sk-test-should-not-persist-123456" },
    });
    const second = await queuedJob({
      idempotencyKey: key,
      input: { apiKey: "sk-test-should-not-persist-123456" },
    });
    expect(second.id).toBe(first.id);
    const [stored] = await db
      .select()
      .from(operatingJobs)
      .where(eq(operatingJobs.id, first.id));
    expect(JSON.stringify(stored.inputRef)).not.toContain("sk-test-should-not-persist");
    expect(stored.inputRef).toMatchObject({ apiKey: "[redacted]" });
  });

  it("claims one due job and leaves the lock held", async () => {
    await db.execute(sql`
      UPDATE operating_jobs
      SET state = 'cancelled', locked_by = NULL
      WHERE state IN ('queued', 'retry_scheduled', 'authorized')
    `);
    const job = await queuedJob();
    const now = new Date();
    const first = await claimDueJob(db, "worker-a", now);
    const second = await claimDueJob(db, "worker-b", new Date(now.getTime() + 10));
    expect(first).toBe(job.id);
    expect(second).toBeNull();
  });

  it("reports health without secrets", async () => {
    const health = await operatingHealth(db);
    expect(health.enabled).toBe(true);
    expect(health.failed).toBeGreaterThan(0);
    expect(JSON.stringify(health)).not.toMatch(/sk-|apiKey|secret/i);
  });

  it("refuses new work when the kill switch is off", async () => {
    process.env.OPERATING_JOBS_ENABLED = "false";
    await expect(queuedJob()).rejects.toMatchObject({ code: "operating_disabled" });
    process.env.OPERATING_JOBS_ENABLED = "true";
  });
});
