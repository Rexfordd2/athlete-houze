import { createHash, randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  appReports,
  athleteDeliveryItems,
  athleteSignals,
  evidenceReceipts,
  operatingConsents,
  operatingJobEvents,
  operatingJobs,
} from "@/db/schema";
import {
  buildAthleteGraphFromReports,
  ingestAppReport,
  upsertConsentedIdentity,
} from "@/lib/intelligence-spine";
import { SOURCE_APPS, type SourceApp } from "@/lib/intelligence-spine/contract";
import {
  authorizationPolicyFor,
  operatingJobsEnabled,
  taskRequiresHumanReview,
} from "./policy";
import { logOperating, redactErrorMessage, redactSecrets } from "./redact";
import type {
  DeliveryKind,
  ExternalToolResult,
  OperatingPlan,
  OperatingTool,
} from "./types";

export class OperatingError extends Error {
  constructor(
    message: string,
    readonly code:
      | "operating_disabled"
      | "not_found"
      | "forbidden"
      | "invalid_state"
      | "consent_revoked"
      | "stale_authorization"
      | "review_required"
      | "conflict",
  ) {
    super(message);
    this.name = "OperatingError";
  }
}

type JobRow = typeof operatingJobs.$inferSelect;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function planHash(plan: OperatingPlan): string {
  return sha256(JSON.stringify(plan));
}

function proposalHash(plan: OperatingPlan, version: number): string {
  return sha256(
    JSON.stringify({
      version,
      proposedAction: plan.proposedAction,
      steps: plan.steps,
    }),
  );
}

function assertEnabled(): void {
  if (!operatingJobsEnabled()) {
    throw new OperatingError("Operating jobs are disabled", "operating_disabled");
  }
}

function readPlan(job: JobRow): OperatingPlan | null {
  const plan = job.resultRef?.plan;
  if (!plan || typeof plan !== "object") return null;
  const record = plan as OperatingPlan;
  if (typeof record.proposedAction !== "string") return null;
  return record;
}

async function writeEvent(
  db: DbExecutor,
  job: { id: string; athleteId: string; correlationId: string },
  fromState: string | null,
  toState: string,
  detail: Record<string, unknown>,
): Promise<void> {
  await db.insert(operatingJobEvents).values({
    jobId: job.id,
    athleteId: job.athleteId,
    fromState,
    toState,
    correlationId: job.correlationId,
    detail: redactSecrets(detail),
  });
  logOperating({
    correlationId: job.correlationId,
    jobId: job.id,
    athleteId: job.athleteId,
    fromState,
    toState,
    ...redactSecrets(detail),
  });
}

async function loadJob(db: DbExecutor, jobId: string): Promise<JobRow> {
  const [job] = await db
    .select()
    .from(operatingJobs)
    .where(eq(operatingJobs.id, jobId))
    .limit(1);
  if (!job) throw new OperatingError("Job not found", "not_found");
  return job;
}

async function loadOwnedJob(
  db: DbExecutor,
  jobId: string,
  athleteId: string,
): Promise<JobRow> {
  const job = await loadJob(db, jobId);
  if (job.athleteId !== athleteId) {
    throw new OperatingError("Job not found", "forbidden");
  }
  return job;
}

async function consentActive(
  db: DbExecutor,
  consentId: string | null,
  athleteId: string,
): Promise<boolean> {
  if (!consentId) return false;
  const [row] = await db
    .select()
    .from(operatingConsents)
    .where(
      and(
        eq(operatingConsents.id, consentId),
        eq(operatingConsents.athleteId, athleteId),
      ),
    )
    .limit(1);
  return row?.status === "active";
}

export async function grantOperatingConsent(
  db: DbExecutor,
  input: { athleteId: string; userId: string; scope: string; now?: Date },
): Promise<{ id: string }> {
  const now = input.now ?? new Date();
  const [row] = await db
    .insert(operatingConsents)
    .values({
      athleteId: input.athleteId,
      userId: input.userId,
      scope: input.scope,
      status: "active",
      grantedAt: now,
      updatedAt: now,
    })
    .returning({ id: operatingConsents.id });
  return { id: row.id };
}

export async function revokeOperatingConsent(
  db: DbExecutor,
  input: { consentId: string; athleteId: string; now?: Date },
): Promise<void> {
  const now = input.now ?? new Date();
  await db
    .update(operatingConsents)
    .set({ status: "revoked", revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(operatingConsents.id, input.consentId),
        eq(operatingConsents.athleteId, input.athleteId),
      ),
    );
  const open = await db
    .select()
    .from(operatingJobs)
    .where(
      and(
        eq(operatingJobs.consentId, input.consentId),
        eq(operatingJobs.athleteId, input.athleteId),
      ),
    );
  for (const job of open) {
    if (job.state === "completed" || job.state === "failed" || job.state === "cancelled") {
      continue;
    }
    await db
      .update(operatingJobs)
      .set({
        state: "cancelled",
        errorCode: "consent_revoked",
        errorMessage: "Consent was revoked",
        updatedAt: now,
      })
      .where(eq(operatingJobs.id, job.id));
    await writeEvent(db, job, job.state, "cancelled", { reason: "consent_revoked" });
  }
}

export async function createOperatingJob(
  db: DbExecutor,
  input: {
    athleteId: string;
    userId: string;
    objective: string;
    taskType: string;
    idempotencyKey: string;
    consentId: string;
    provider?: string;
    input?: Record<string, unknown>;
    parentJobId?: string;
    correlationId?: string;
    causationId?: string;
    maxAttempts?: number;
  },
): Promise<JobRow> {
  assertEnabled();
  if (!(await consentActive(db, input.consentId, input.athleteId))) {
    throw new OperatingError("Consent is not active", "consent_revoked");
  }
  const correlationId = input.correlationId ?? randomUUID();
  const inserted = await db
    .insert(operatingJobs)
    .values({
      athleteId: input.athleteId,
      userId: input.userId,
      objective: input.objective,
      taskType: input.taskType,
      state: "queued",
      authorizationPolicy: authorizationPolicyFor(input.taskType),
      maxAttempts: input.maxAttempts ?? 3,
      idempotencyKey: input.idempotencyKey,
      provider: input.provider ?? null,
      inputRef: redactSecrets(input.input ?? {}),
      consentId: input.consentId,
      parentJobId: input.parentJobId ?? null,
      correlationId,
      causationId: input.causationId ?? null,
      reviewState: taskRequiresHumanReview(input.taskType)
        ? "proposed"
        : "not_required",
    })
    .onConflictDoNothing()
    .returning();
  const job =
    inserted[0] ??
    (
      await db
        .select()
        .from(operatingJobs)
        .where(
          and(
            eq(operatingJobs.athleteId, input.athleteId),
            eq(operatingJobs.idempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1)
    )[0];
  if (!job) throw new OperatingError("Job conflict", "conflict");
  if (inserted[0]) {
    await writeEvent(db, job, null, "queued", { taskType: job.taskType });
  }
  return job;
}

export async function planOperatingJob(
  db: DbExecutor,
  input: {
    jobId: string;
    athleteId: string;
    plan: OperatingPlan;
    providerName: string;
  },
): Promise<JobRow> {
  assertEnabled();
  const job = await loadOwnedJob(db, input.jobId, input.athleteId);
  if (job.state !== "queued" && job.state !== "retry_scheduled") {
    throw new OperatingError(`Cannot plan from ${job.state}`, "invalid_state");
  }
  const now = new Date();
  const hash = planHash(input.plan);
  const [updated] = await db
    .update(operatingJobs)
    .set({
      state: "awaiting_authorization",
      provider: input.providerName,
      proposalVersion: 1,
      resultRef: { plan: input.plan, planHash: hash },
      heartbeatAt: now,
      updatedAt: now,
      errorCode: null,
      errorMessage: null,
    })
    .where(eq(operatingJobs.id, job.id))
    .returning();
  await writeEvent(db, job, job.state, "planning", { provider: input.providerName });
  await writeEvent(db, job, "planning", "awaiting_authorization", {
    planHash: hash,
  });
  return updated;
}

export async function authorizeOperatingJob(
  db: DbExecutor,
  input: { jobId: string; athleteId: string; actorUserId: string },
): Promise<JobRow> {
  assertEnabled();
  const job = await loadOwnedJob(db, input.jobId, input.athleteId);
  if (job.userId !== input.actorUserId) {
    throw new OperatingError("Job not found", "forbidden");
  }
  if (!(await consentActive(db, job.consentId, job.athleteId))) {
    throw new OperatingError("Consent is not active", "consent_revoked");
  }
  if (job.state !== "awaiting_authorization") {
    throw new OperatingError(`Cannot authorize from ${job.state}`, "invalid_state");
  }
  const plan = readPlan(job);
  if (!plan) throw new OperatingError("Job has no plan", "invalid_state");
  const hash = planHash(plan);
  const now = new Date();
  const [updated] = await db
    .update(operatingJobs)
    .set({
      state: "authorized",
      authorizationPlanHash: hash,
      updatedAt: now,
    })
    .where(eq(operatingJobs.id, job.id))
    .returning();
  await writeEvent(db, job, job.state, "authorized", { planHash: hash });
  return updated;
}

async function markReviewGate(db: DbExecutor, job: JobRow): Promise<JobRow> {
  const now = new Date();
  const [updated] = await db
    .update(operatingJobs)
    .set({
      state: "awaiting_review",
      reviewState: "awaiting_review",
      updatedAt: now,
    })
    .where(eq(operatingJobs.id, job.id))
    .returning();
  await writeEvent(db, job, job.state, "awaiting_review", {
    reason: "human_review_required",
  });
  return updated;
}

export async function executeOperatingJob(
  db: DbExecutor,
  input: { jobId: string; athleteId: string; tool?: OperatingTool; workerId?: string },
): Promise<JobRow> {
  assertEnabled();
  const job = await loadOwnedJob(db, input.jobId, input.athleteId);
  if (!(await consentActive(db, job.consentId, job.athleteId))) {
    const now = new Date();
    const [updated] = await db
      .update(operatingJobs)
      .set({
        state: "cancelled",
        errorCode: "consent_revoked",
        errorMessage: "Consent was revoked",
        updatedAt: now,
      })
      .where(eq(operatingJobs.id, job.id))
      .returning();
    await writeEvent(db, job, job.state, "cancelled", { reason: "consent_revoked" });
    return updated;
  }
  if (job.state !== "authorized" && job.state !== "retry_scheduled") {
    throw new OperatingError(`Cannot execute from ${job.state}`, "invalid_state");
  }
  const plan = readPlan(job);
  if (!plan || !job.authorizationPlanHash) {
    throw new OperatingError("Job is not authorized", "invalid_state");
  }
  if (planHash(plan) !== job.authorizationPlanHash) {
    const now = new Date();
    const [updated] = await db
      .update(operatingJobs)
      .set({
        state: "awaiting_authorization",
        errorCode: "stale_authorization",
        errorMessage: "Plan changed after authorization",
        authorizationPlanHash: null,
        updatedAt: now,
      })
      .where(eq(operatingJobs.id, job.id))
      .returning();
    await writeEvent(db, job, job.state, "awaiting_authorization", {
      reason: "stale_authorization",
    });
    return updated;
  }
  if (taskRequiresHumanReview(job.taskType)) {
    const approved = proposalHash(plan, job.proposalVersion);
    if (job.reviewState !== "approved" || job.approvedProposalHash !== approved) {
      return markReviewGate(db, job);
    }
  }

  const now = new Date();
  const attempt = job.attemptCount + 1;
  await db
    .update(operatingJobs)
    .set({
      state: "running",
      attemptCount: attempt,
      heartbeatAt: now,
      lockedBy: input.workerId ?? "worker",
      updatedAt: now,
    })
    .where(eq(operatingJobs.id, job.id));
  await writeEvent(db, job, job.state, "running", { attempt });

  try {
    const held = await heldReceipts(db, job.id);
    if (held.length > 0) {
      await db
        .update(operatingJobs)
        .set({ state: "waiting_external", updatedAt: new Date() })
        .where(eq(operatingJobs.id, job.id));
      return drainHeldEvidence(db, job.id);
    }
    if (!input.tool) {
      throw new OperatingError("No tool configured", "invalid_state");
    }
    const result = await input.tool({
      jobId: job.id,
      athleteId: job.athleteId,
      taskType: job.taskType,
      proposal: plan,
    });
    if (result.status === "waiting") {
      const [waiting] = await db
        .update(operatingJobs)
        .set({ state: "waiting_external", updatedAt: new Date(), heartbeatAt: new Date() })
        .where(eq(operatingJobs.id, job.id))
        .returning();
      await writeEvent(db, job, "running", "waiting_external", {
        sourceSystem: result.sourceSystem,
      });
      return waiting;
    }
    return acceptExternalEvidence(db, {
      jobId: job.id,
      athleteId: job.athleteId,
      evidence: result,
    });
  } catch (error) {
    if (error instanceof OperatingError && error.code === "forbidden") throw error;
    const message = redactErrorMessage(error);
    const dead = attempt >= job.maxAttempts;
    const next = dead ? "failed" : "retry_scheduled";
    const [updated] = await db
      .update(operatingJobs)
      .set({
        state: next,
        errorCode: dead ? "dead_letter" : "retry_scheduled",
        errorMessage: message,
        nextRetryAt: dead ? null : new Date(Date.now() + attempt * 1000),
        updatedAt: new Date(),
      })
      .where(eq(operatingJobs.id, job.id))
      .returning();
    await writeEvent(db, job, "running", next, { error: message, attempt });
    return updated;
  }
}

export async function approveOperatingJob(
  db: DbExecutor,
  input: { jobId: string; athleteId: string; reviewerId: string },
): Promise<JobRow> {
  assertEnabled();
  const job = await loadOwnedJob(db, input.jobId, input.athleteId);
  if (job.state !== "awaiting_review") {
    throw new OperatingError(`Cannot approve from ${job.state}`, "invalid_state");
  }
  const plan = readPlan(job);
  if (!plan) throw new OperatingError("Job has no plan", "invalid_state");
  const hash = proposalHash(plan, job.proposalVersion);
  const [updated] = await db
    .update(operatingJobs)
    .set({
      state: "authorized",
      reviewState: "approved",
      approvedProposalHash: hash,
      updatedAt: new Date(),
    })
    .where(eq(operatingJobs.id, job.id))
    .returning();
  await writeEvent(db, job, job.state, "authorized", {
    review: "approved",
    reviewerId: input.reviewerId,
    proposalHash: hash,
  });
  return updated;
}

export async function rejectOperatingJob(
  db: DbExecutor,
  input: { jobId: string; athleteId: string; reviewerId: string; reason: string },
): Promise<JobRow> {
  assertEnabled();
  const job = await loadOwnedJob(db, input.jobId, input.athleteId);
  if (job.state !== "awaiting_review") {
    throw new OperatingError(`Cannot reject from ${job.state}`, "invalid_state");
  }
  const [updated] = await db
    .update(operatingJobs)
    .set({
      state: "cancelled",
      reviewState: "rejected",
      errorCode: "review_rejected",
      errorMessage: input.reason.slice(0, 300),
      updatedAt: new Date(),
    })
    .where(eq(operatingJobs.id, job.id))
    .returning();
  await writeEvent(db, job, job.state, "cancelled", {
    review: "rejected",
    reviewerId: input.reviewerId,
  });
  return updated;
}

export async function editOperatingProposal(
  db: DbExecutor,
  input: { jobId: string; athleteId: string; proposedAction: string },
): Promise<JobRow> {
  assertEnabled();
  const job = await loadOwnedJob(db, input.jobId, input.athleteId);
  const plan = readPlan(job);
  if (!plan) throw new OperatingError("Job has no plan", "invalid_state");
  const nextPlan: OperatingPlan = {
    ...plan,
    proposedAction: input.proposedAction,
  };
  const version = job.proposalVersion + 1;
  const [updated] = await db
    .update(operatingJobs)
    .set({
      state: "awaiting_review",
      reviewState: "awaiting_review",
      proposalVersion: version,
      approvedProposalHash: null,
      resultRef: { ...job.resultRef, plan: nextPlan, planHash: planHash(nextPlan) },
      updatedAt: new Date(),
    })
    .where(eq(operatingJobs.id, job.id))
    .returning();
  await writeEvent(db, job, job.state, "awaiting_review", {
    reason: "proposal_edited",
    proposalVersion: version,
  });
  return updated;
}

function isSourceApp(value: string): value is SourceApp {
  return (SOURCE_APPS as readonly string[]).includes(value);
}

async function heldReceipts(db: DbExecutor, jobId: string) {
  return db
    .select()
    .from(evidenceReceipts)
    .where(
      and(
        eq(evidenceReceipts.jobId, jobId),
        eq(evidenceReceipts.verificationStatus, "held"),
      ),
    );
}

export async function acceptExternalEvidence(
  db: DbExecutor,
  input: {
    jobId: string;
    athleteId: string;
    evidence: ExternalToolResult;
  },
): Promise<JobRow> {
  assertEnabled();
  const job = await loadOwnedJob(db, input.jobId, input.athleteId);
  if (!(await consentActive(db, job.consentId, job.athleteId))) {
    throw new OperatingError("Consent is not active", "consent_revoked");
  }
  const existing = await db
    .select()
    .from(evidenceReceipts)
    .where(
      and(
        eq(evidenceReceipts.sourceSystem, input.evidence.sourceSystem),
        eq(evidenceReceipts.idempotencyKey, input.evidence.idempotencyKey),
      ),
    )
    .limit(1);
  if (existing[0]) {
    if (existing[0].athleteId !== job.athleteId) {
      throw new OperatingError("Job not found", "forbidden");
    }
    await writeEvent(db, job, job.state, job.state, { evidence: "replay" });
    return loadJob(db, job.id);
  }

  const now = new Date();
  const integrity = sha256(
    JSON.stringify({
      source: input.evidence.sourceSystem,
      eventId: input.evidence.eventId,
      idempotencyKey: input.evidence.idempotencyKey,
    }),
  );
  const ready = job.state === "waiting_external" || job.state === "running";
  const [receipt] = await db
    .insert(evidenceReceipts)
    .values({
      jobId: job.id,
      athleteId: job.athleteId,
      sourceSystem: input.evidence.sourceSystem,
      taskType: job.taskType,
      status: input.evidence.status,
      occurredAt: new Date(input.evidence.occurredAt),
      receivedAt: now,
      subject: input.evidence.subject.slice(0, 200),
      payloadReference: input.evidence.eventId,
      ingestRef: redactSecrets({
        sourceSystem: input.evidence.sourceSystem,
        externalAthleteId: input.evidence.externalAthleteId,
        eventType: input.evidence.eventType,
        eventId: input.evidence.eventId,
        idempotencyKey: input.evidence.idempotencyKey,
        occurredAt: input.evidence.occurredAt,
        subject: input.evidence.subject,
        status: input.evidence.status,
        payload: input.evidence.payload,
        units: input.evidence.units ?? {},
      }),
      integrityHash: integrity,
      consentId: job.consentId,
      verificationStatus: ready ? "pending" : "held",
      idempotencyKey: input.evidence.idempotencyKey,
    })
    .returning();

  if (!ready) {
    await writeEvent(db, job, job.state, job.state, {
      evidence: "held",
      receiptId: receipt.id,
    });
    return loadJob(db, job.id);
  }
  return applyReceipt(db, job, receipt.id, input.evidence);
}

async function drainHeldEvidence(db: DbExecutor, jobId: string): Promise<JobRow> {
  const job = await loadJob(db, jobId);
  const held = await heldReceipts(db, jobId);
  let current = job;
  for (const receipt of held) {
    current = await applyReceipt(db, current, receipt.id, null);
  }
  return current;
}

function evidenceFromRef(value: unknown): ExternalToolResult | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<ExternalToolResult>;
  if (
    typeof record.sourceSystem !== "string" ||
    typeof record.eventId !== "string" ||
    typeof record.externalAthleteId !== "string" ||
    typeof record.eventType !== "string" ||
    typeof record.idempotencyKey !== "string" ||
    typeof record.occurredAt !== "string" ||
    typeof record.subject !== "string"
  ) {
    return null;
  }
  return {
    status: record.status === "waiting" ? "waiting" : "completed",
    sourceSystem: record.sourceSystem,
    externalAthleteId: record.externalAthleteId,
    eventType: record.eventType,
    eventId: record.eventId,
    idempotencyKey: record.idempotencyKey,
    occurredAt: record.occurredAt,
    subject: record.subject,
    payload:
      record.payload && typeof record.payload === "object" ? record.payload : {},
    units: record.units,
  };
}

function reportPayload(evidence: ExternalToolResult): Record<string, unknown> {
  const metrics =
    evidence.payload.metrics && typeof evidence.payload.metrics === "object"
      ? evidence.payload.metrics
      : undefined;
  const attributes =
    evidence.payload.attributes && typeof evidence.payload.attributes === "object"
      ? Object.fromEntries(
          Object.entries(evidence.payload.attributes as Record<string, unknown>).filter(
            ([key]) => !/operator|prompt|secret|token|password/i.test(key),
          ),
        )
      : undefined;
  return {
    title: evidence.subject.slice(0, 200),
    summary: evidence.subject.slice(0, 200),
    ...(metrics ? { metrics } : {}),
    ...(attributes ? { attributes } : {}),
  };
}

async function applyReceipt(
  db: DbExecutor,
  job: JobRow,
  receiptId: string,
  evidence: ExternalToolResult | null,
): Promise<JobRow> {
  const [receipt] = await db
    .select()
    .from(evidenceReceipts)
    .where(eq(evidenceReceipts.id, receiptId))
    .limit(1);
  if (!receipt) throw new OperatingError("Receipt missing", "not_found");
  const resolved = evidence ?? evidenceFromRef(receipt.ingestRef);
  if (!resolved) {
    throw new OperatingError("Held evidence is missing its reference", "conflict");
  }
  if (!isSourceApp(resolved.sourceSystem)) {
    await db
      .update(evidenceReceipts)
      .set({ verificationStatus: "verified" })
      .where(eq(evidenceReceipts.id, receipt.id));
    return completeFromReceipt(db, job, receipt.id, resolved.sourceSystem);
  }

  await upsertConsentedIdentity(db, {
    athleteId: job.athleteId,
    sourceApp: resolved.sourceSystem,
    externalAthleteId: resolved.externalAthleteId,
    linkedBy: "operating_job",
    linkedByUserId: job.userId,
  });
  const reportedAt = new Date().toISOString();
  const body = {
    schemaVersion: "1.0.0",
    eventId: resolved.eventId,
    eventType: resolved.eventType,
    sourceApp: resolved.sourceSystem,
    sourceEnvironment: "test",
    externalAthleteId: resolved.externalAthleteId,
    athleteId: job.athleteId,
    occurredAt: resolved.occurredAt,
    reportedAt,
    idempotencyKey: resolved.idempotencyKey,
    payload: reportPayload(resolved),
    units: resolved.units ?? {},
    provenance: {
      sourceRecordId: resolved.eventId,
      correlationId: job.correlationId,
      verificationStatus: "source_attested" as const,
      sourceReferences: [
        { type: resolved.sourceSystem, id: resolved.eventId },
      ],
    },
    consent: { athleteConsent: true, sharingScope: "internal" as const },
  };
  const rawBody = JSON.stringify(body);
  const ingested = await ingestAppReport(db, { rawBody, parsedJson: body });
  if (ingested.status === "rejected") {
    throw new OperatingError(ingested.errorCode, "conflict");
  }
  await db
    .update(evidenceReceipts)
    .set({
      verificationStatus: ingested.duplicate ? "replayed" : "verified",
      appReportId: ingested.reportId,
    })
    .where(eq(evidenceReceipts.id, receipt.id));
  if (ingested.duplicate) {
    await writeEvent(db, job, job.state, job.state, { evidence: "replay" });
    return loadJob(db, job.id);
  }
  return completeFromReceipt(db, job, receipt.id, resolved.sourceSystem);
}

async function completeFromReceipt(
  db: DbExecutor,
  job: JobRow,
  receiptId: string,
  sourceSystem: string,
): Promise<JobRow> {
  const reports = await db
    .select()
    .from(appReports)
    .where(eq(appReports.athleteId, job.athleteId));
  const graph = buildAthleteGraphFromReports(reports);
  const plan = readPlan(job);
  const evidenceIds = Array.from(new Set([...(job.evidenceIds ?? []), receiptId]));
  const now = new Date();
  const [updated] = await db
    .update(operatingJobs)
    .set({
      state: "completed",
      evidenceIds,
      resultRef: {
        ...job.resultRef,
        graph: {
          totalEvidence: graph.totalEvidence,
          sourceApps: graph.sourceApps,
        },
      },
      updatedAt: now,
      errorCode: null,
      errorMessage: null,
    })
    .where(eq(operatingJobs.id, job.id))
    .returning();
  await writeEvent(db, job, job.state, "completed", {
    receiptId,
    sourceSystem,
  });
  await publishDelivery(db, updated, sourceSystem, receiptId, plan, graph.sourceApps);
  return updated;
}

async function publishDelivery(
  db: DbExecutor,
  job: JobRow,
  sourceSystem: string,
  receiptId: string,
  plan: OperatingPlan | null,
  sourceApps: string[],
): Promise<void> {
  const items: Array<{ kind: DeliveryKind; title: string; body: string }> = [
    {
      kind: "task_completion",
      title: "Task completed",
      body: `Completed ${job.taskType} for this athlete.`,
    },
    {
      kind: "verified_result",
      title: "Verified result",
      body: `Source ${sourceSystem} returned a verified result.`,
    },
  ];
  if (sourceApps.length > 0) {
    items.push({
      kind: "intelligence_summary",
      title: "Intelligence update",
      body: `Evidence from ${sourceApps.join(", ")} is on this athlete's graph.`,
    });
  }
  if (plan?.nextAction) {
    items.push({
      kind: "next_action",
      title: "Next action",
      body: plan.nextAction,
    });
  }
  if (job.reviewState === "approved") {
    items.push({
      kind: "approved_recommendation",
      title: "Approved recommendation",
      body: plan?.proposedAction ?? "Approved recommendation.",
    });
  }
  await db.insert(athleteDeliveryItems).values(
    items.map((item) => ({
      athleteId: job.athleteId,
      jobId: job.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      evidenceIds: [receiptId],
      sourceSystem,
    })),
  );
}

export async function listAthleteDelivery(db: DbExecutor, athleteId: string) {
  const rows = await db
    .select()
    .from(athleteDeliveryItems)
    .where(eq(athleteDeliveryItems.athleteId, athleteId))
    .orderBy(desc(athleteDeliveryItems.createdAt));
  return rows.map((row) => ({
    id: row.id,
    athleteId: row.athleteId,
    jobId: row.jobId,
    kind: row.kind,
    title: row.title,
    body: row.body,
    evidenceIds: row.evidenceIds,
    sourceSystem: row.sourceSystem,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function listJobsForAthlete(db: DbExecutor, athleteId: string) {
  return db
    .select()
    .from(operatingJobs)
    .where(eq(operatingJobs.athleteId, athleteId))
    .orderBy(asc(operatingJobs.createdAt));
}

export async function recoverStaleJobs(
  db: DbExecutor,
  input: { staleBefore: Date; now?: Date },
): Promise<{ recovered: number; deadLettered: number }> {
  assertEnabled();
  const now = input.now ?? new Date();
  const stale = await db
    .select()
    .from(operatingJobs)
    .where(
      and(
        inArray(operatingJobs.state, ["running", "planning"]),
        lte(operatingJobs.heartbeatAt, input.staleBefore),
      ),
    );
  let recovered = 0;
  let deadLettered = 0;
  for (const job of stale) {
    const dead = job.attemptCount >= job.maxAttempts;
    const next = dead ? "failed" : "retry_scheduled";
    await db
      .update(operatingJobs)
      .set({
        state: next,
        errorCode: dead ? "dead_letter" : "restarted",
        errorMessage: dead ? "Attempt budget exhausted after restart" : "Recovered after restart",
        nextRetryAt: dead ? null : now,
        lockedBy: null,
        updatedAt: now,
      })
      .where(eq(operatingJobs.id, job.id));
    await writeEvent(db, job, job.state, next, { reason: "restart_recovery" });
    if (dead) deadLettered += 1;
    else recovered += 1;
  }
  return { recovered, deadLettered };
}

export async function claimDueJob(
  db: DbExecutor,
  workerId: string,
  now = new Date(),
): Promise<string | null> {
  assertEnabled();
  const nowIso = now.toISOString();
  const staleIso = new Date(now.getTime() - 30_000).toISOString();
  const result = await db.execute<{ id: string }>(sql`
    WITH next AS (
      SELECT id FROM operating_jobs
      WHERE (
        state = 'queued'
        OR (state = 'retry_scheduled' AND (next_retry_at IS NULL OR next_retry_at <= ${nowIso}::timestamptz))
        OR state = 'authorized'
      )
      AND (
        locked_by IS NULL
        OR heartbeat_at IS NULL
        OR heartbeat_at < ${staleIso}::timestamptz
      )
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE operating_jobs AS job
    SET locked_by = ${workerId},
        heartbeat_at = ${nowIso}::timestamptz,
        updated_at = ${nowIso}::timestamptz
    FROM next
    WHERE job.id = next.id
    RETURNING job.id
  `);
  const row = Array.isArray(result) ? result[0] : undefined;
  return row?.id ?? null;
}

export async function operatingHealth(db: DbExecutor) {
  const jobs = await db.select().from(operatingJobs);
  const counts: Record<string, number> = {};
  for (const job of jobs) counts[job.state] = (counts[job.state] ?? 0) + 1;
  const receipts = await db.select().from(evidenceReceipts);
  const sources: Record<string, { count: number; lastReceivedAt: string | null }> = {};
  for (const receipt of receipts) {
    const current = sources[receipt.sourceSystem] ?? { count: 0, lastReceivedAt: null };
    current.count += 1;
    const iso = receipt.receivedAt.toISOString();
    if (!current.lastReceivedAt || iso > current.lastReceivedAt) {
      current.lastReceivedAt = iso;
    }
    sources[receipt.sourceSystem] = current;
  }
  const signals = await db.select({ id: athleteSignals.id }).from(athleteSignals);
  return {
    enabled: operatingJobsEnabled(),
    counts,
    reviewQueue: jobs.filter((job) => job.state === "awaiting_review").length,
    failed: counts.failed ?? 0,
    retryScheduled: counts.retry_scheduled ?? 0,
    sources,
    signalCount: signals.length,
  };
}

export async function countSignalsForAthlete(db: DbExecutor, athleteId: string) {
  const rows = await db
    .select({ id: athleteSignals.id, source: athleteSignals.source })
    .from(athleteSignals)
    .where(eq(athleteSignals.athleteId, athleteId));
  return rows;
}
