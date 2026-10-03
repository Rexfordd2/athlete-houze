import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingJobs } from "@/db/schema";
import { authorizationPolicyFor, operatingJobsEnabled, taskRequiresHumanReview } from "./policy";
import { redactSecrets } from "./redact";

/**
 * Creates one queued operating job and its initial lifecycle event.
 *
 * A new job is authorized inside the same PostgreSQL statement that inserts
 * the job and its queued event. The statement requires an active
 * athlete_user_relationships row for the user and athlete, and locks the
 * matching active operating_consents row for that statement. Neon HTTP runs
 * one statement as one transaction, so this does not use a transaction
 * callback. The consent lock lasts only for that statement.
 */
export class OperatingCreateError extends Error {
  readonly code:
    | "disabled"
    | "unauthorized_athlete"
    | "consent_inactive"
    | "idempotency_conflict"
    | "parent_missing"
    | "create_failed";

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

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, child]) => child !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
    return `{${entries
      .map(([key, child]) => `${JSON.stringify(key)}:${stableStringify(child)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function sameRedactedInput(stored: unknown, redacted: Record<string, unknown>): boolean {
  const persisted = JSON.parse(JSON.stringify(redacted)) as unknown;
  return stableStringify(stored ?? {}) === stableStringify(persisted);
}

function sameCreation(
  existing: CreatedOperatingJob,
  input: CreateOperatingJobInput,
  redactedInput: Record<string, unknown>,
): boolean {
  return (
    existing.userId === input.userId &&
    existing.objective === input.objective &&
    existing.taskType === input.taskType &&
    existing.consentId === input.consentId &&
    (existing.parentJobId ?? null) === (input.parentJobId ?? null) &&
    (existing.causationId ?? null) === (input.causationId ?? null) &&
    (existing.provider ?? null) === (input.provider ?? null) &&
    existing.maxAttempts === (input.maxAttempts ?? 3) &&
    sameRedactedInput(existing.inputRef, redactedInput)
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

function statementRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  if (
    result &&
    typeof result === "object" &&
    "rows" in result &&
    Array.isArray((result as { rows: unknown }).rows)
  ) {
    return (result as { rows: Record<string, unknown>[] }).rows;
  }
  return [];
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

  const safeInput = redactSecrets(input.input ?? {}) as Record<string, unknown>;
  const existing = await loadJob(db, input.athleteId, input.idempotencyKey);
  if (existing) {
    if (!sameCreation(existing, input, safeInput)) {
      throw new OperatingCreateError(
        "Idempotency key was reused for a different request",
        "idempotency_conflict",
      );
    }
    return existing;
  }

  const correlationId = input.correlationId ?? randomUUID();
  const policy = authorizationPolicyFor(input.taskType);
  const reviewState = taskRequiresHumanReview(input.taskType) ? "proposed" : "not_required";
  const parentId = input.parentJobId ?? null;
  const causationId = input.causationId ?? null;
  const provider = input.provider ?? null;
  const maxAttempts = input.maxAttempts ?? 3;
  const detail = JSON.stringify({ taskType: input.taskType });
  const persistedInput = JSON.stringify(safeInput);

  let actorCount = 0;
  let consentCount = 0;

  try {
    const result = await db.execute(sql`
      WITH authorized_actor AS (
        SELECT user_id, athlete_id
        FROM athlete_user_relationships
        WHERE user_id = ${input.userId}::uuid
          AND athlete_id = ${input.athleteId}::uuid
          AND status = 'active'
        LIMIT 1
      ),
      active_consent AS MATERIALIZED (
        SELECT id, athlete_id, user_id
        FROM operating_consents
        WHERE id = ${input.consentId}::uuid
          AND athlete_id = ${input.athleteId}::uuid
          AND user_id = ${input.userId}::uuid
          AND status = 'active'
        FOR UPDATE
      ),
      inserted_job AS (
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
        )
        SELECT
          actor.athlete_id,
          actor.user_id,
          ${input.objective},
          ${input.taskType},
          'queued',
          ${policy},
          ${maxAttempts},
          ${input.idempotencyKey},
          ${provider},
          ${persistedInput}::jsonb,
          ${reviewState},
          ${parentId}::uuid,
          ${correlationId},
          ${causationId},
          consent.id
        FROM authorized_actor AS actor
        CROSS JOIN active_consent AS consent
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
        (SELECT count(*)::int FROM authorized_actor) AS actor_count,
        (SELECT count(*)::int FROM active_consent) AS consent_count,
        (SELECT id FROM inserted_job) AS job_id,
        (SELECT count(*)::int FROM inserted_event) AS event_count
    `);
    const [row] = statementRows(result);
    if (!row) {
      throw new OperatingCreateError("Operating job was not created", "create_failed");
    }
    actorCount = Number(row.actor_count ?? Number.NaN);
    consentCount = Number(row.consent_count ?? Number.NaN);
    if (!Number.isFinite(actorCount) || !Number.isFinite(consentCount)) {
      throw new OperatingCreateError("Operating job was not created", "create_failed");
    }
  } catch (error) {
    if (error instanceof OperatingCreateError) throw error;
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

  if (actorCount < 1) {
    throw new OperatingCreateError("Athlete access is not active", "unauthorized_athlete");
  }
  if (consentCount < 1) {
    throw new OperatingCreateError(
      "Consent is not active for this athlete",
      "consent_inactive",
    );
  }

  const job = await loadJob(db, input.athleteId, input.idempotencyKey);
  if (!job) {
    throw new OperatingCreateError("Operating job was not created", "create_failed");
  }
  if (!sameCreation(job, input, safeInput)) {
    throw new OperatingCreateError(
      "Idempotency key was reused for a different request",
      "idempotency_conflict",
    );
  }
  return job;
}
