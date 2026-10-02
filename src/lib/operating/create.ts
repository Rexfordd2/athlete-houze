import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingConsents, operatingJobs } from "@/db/schema";
import { authorizationPolicyFor, operatingJobsEnabled, taskRequiresHumanReview } from "./policy";
import { redactSecrets } from "./redact";

/**
 * Creates one queued operating job and its initial lifecycle event.
 *
 * The write is a single PostgreSQL statement (CTE). Neon HTTP on Workers
 * cannot run a Drizzle transaction callback. One statement still commits
 * the job and the event together or not at all.
 */
export class OperatingCreateError extends Error {
  readonly code: "disabled" | "consent_inactive" | "idempotency_conflict" | "parent_missing" | "create_failed";

  constructor(
    message: string,
    code: OperatingCreateError["code"],
  ) {
    super(message);
    this.name = "OperatingCreateError";
    this.code = code;
  }
}

export type CreateOperatingJobInput = {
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
};

export type CreatedOperatingJob = typeof operatingJobs.$inferSelect;

type CreateOptions = {
  env?: Record<string, string | undefined>;
};

function sameCreation(
  existing: CreatedOperatingJob,
  input: CreateOperatingJobInput,
): boolean {
  return (
    existing.userId === input.userId &&
    existing.objective === input.objective &&
    existing.taskType === input.taskType &&
    existing.consentId === input.consentId &&
    (existing.parentJobId ?? null) === (input.parentJobId ?? null) &&
    (existing.causationId ?? null) === (input.causationId ?? null)
  );
}

function errorChain(error: unknown): string {
  const parts: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as {
      code?: unknown;
      constraint?: unknown;
      message?: unknown;
      detail?: unknown;
      cause?: unknown;
    };
    for (const value of [record.code, record.constraint, record.message, record.detail]) {
      if (typeof value === "string") parts.push(value);
    }
    current = record.cause;
  }
  return parts.join(" ");
}

async function loadJob(
  db: DbClient,
  athleteId: string,
  idempotencyKey: string,
): Promise<CreatedOperatingJob | undefined> {
  const [job] = await db
    .select()
    .from(operatingJobs)
    .where(
      and(
        eq(operatingJobs.athleteId, athleteId),
        eq(operatingJobs.idempotencyKey, idempotencyKey),
      ),
    )
    .limit(1);
  return job;
}

async function consentIsActive(
  db: DbClient,
  consentId: string,
  athleteId: string,
): Promise<boolean> {
  const [consent] = await db
    .select({ id: operatingConsents.id })
    .from(operatingConsents)
    .where(
      and(
        eq(operatingConsents.id, consentId),
        eq(operatingConsents.athleteId, athleteId),
        eq(operatingConsents.status, "active"),
      ),
    )
    .limit(1);
  return Boolean(consent);
}

export async function createOperatingJob(
  db: DbClient,
  input: CreateOperatingJobInput,
  options: CreateOptions = {},
): Promise<CreatedOperatingJob> {
  const enabled = options.env
    ? operatingJobsEnabled(options.env)
    : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingCreateError("Operating jobs are disabled", "disabled");
  }

  const safeInput = redactSecrets(input.input ?? {});
  const existing = await loadJob(db, input.athleteId, input.idempotencyKey);
  if (existing) {
    if (!sameCreation(existing, input)) {
      throw new OperatingCreateError(
        "Idempotency key was reused for a different request",
        "idempotency_conflict",
      );
    }
    return existing;
  }

  if (!(await consentIsActive(db, input.consentId, input.athleteId))) {
    throw new OperatingCreateError(
      "Consent is not active for this athlete",
      "consent_inactive",
    );
  }

  const correlationId = input.correlationId ?? randomUUID();
  const policy = authorizationPolicyFor(input.taskType);
  const reviewState = taskRequiresHumanReview(input.taskType) ? "proposed" : "not_required";
  const parentId = input.parentJobId ?? null;
  const causationId = input.causationId ?? null;
  const provider = input.provider ?? null;
  const maxAttempts = input.maxAttempts ?? 3;
  const detail = JSON.stringify({ taskType: input.taskType });

  try {
    await db.execute(sql`
      WITH inserted_job AS (
        INSERT INTO operating_jobs (
          athlete_id,
          user_id,
          objective,
          task_type,
          state,
          authorization_policy,
          max_attempts,
          idempotency_key,
          provider,
          input_ref,
          review_state,
          parent_job_id,
          correlation_id,
          causation_id,
          consent_id
        ) VALUES (
          ${input.athleteId}::uuid,
          ${input.userId}::uuid,
          ${input.objective},
          ${input.taskType},
          'queued',
          ${policy},
          ${maxAttempts},
          ${input.idempotencyKey},
          ${provider},
          ${JSON.stringify(safeInput)}::jsonb,
          ${reviewState},
          ${parentId}::uuid,
          ${correlationId},
          ${causationId},
          ${input.consentId}::uuid
        )
        ON CONFLICT (athlete_id, idempotency_key) DO NOTHING
        RETURNING id, athlete_id, correlation_id
      ),
      inserted_event AS (
        INSERT INTO operating_job_events (
          job_id,
          athlete_id,
          from_state,
          to_state,
          correlation_id,
          detail
        )
        SELECT id, athlete_id, NULL, 'queued', correlation_id, ${detail}::jsonb
        FROM inserted_job
        RETURNING id
      )
      SELECT
        (SELECT id FROM inserted_job) AS job_id,
        (SELECT count(*)::int FROM inserted_event) AS event_count
    `);
  } catch (error) {
    const chain = errorChain(error);
    if (chain.includes("23503") && chain.includes("operating_jobs_parent_fk")) {
      throw new OperatingCreateError("Parent job does not exist", "parent_missing");
    }
    if (chain.includes("23503") && chain.includes("operating_jobs_consent_fk")) {
      throw new OperatingCreateError(
        "Consent is not active for this athlete",
        "consent_inactive",
      );
    }
    throw new OperatingCreateError("Operating job was not created", "create_failed");
  }

  const job = await loadJob(db, input.athleteId, input.idempotencyKey);
  if (!job) {
    throw new OperatingCreateError("Operating job was not created", "create_failed");
  }
  if (!sameCreation(job, input)) {
    throw new OperatingCreateError(
      "Idempotency key was reused for a different request",
      "idempotency_conflict",
    );
  }
  return job;
}
