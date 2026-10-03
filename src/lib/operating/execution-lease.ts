import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingJobsEnabled } from "./policy";
import { redactSecrets } from "./redact";
import { INTERNAL_SAFE_TASK_TYPES } from "./types";

/**
 * Execution eligibility, claim, and lease heartbeat.
 * A claim moves authorized work to running and records a fencing attempt.
 * It does not call a tool, accept evidence, or complete the job.
 * Neon HTTP commits one statement atomically, so this does not use a
 * transaction callback.
 *
 * Plan hashes match operatingPlanHash. Approval hashes match
 * operatingReviewApprovalHash: {"planHash","proposalVersion"}.
 */
export class OperatingLeaseError extends Error {
  readonly code: "disabled" | "invalid_worker" | "lease_lost" | "claim_failed";

  constructor(message: string, code: OperatingLeaseError["code"]) {
    super(message);
    this.name = "OperatingLeaseError";
    this.code = code;
  }
}

export type LeaseOptions = {
  env?: Record<string, string | undefined>;
};

export type OperatingExecutionLease = {
  jobId: string;
  athleteId: string;
  workerId: string;
  attempt: number;
  correlationId: string;
  planHash: string;
  proposalVersion: number;
  claimedAt: Date;
};

const WORKER_ID = /^[A-Za-z0-9._:-]{1,128}$/;

type JobAlias = "j" | "job";

function assertEnabled(options: LeaseOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingLeaseError("Operating jobs are disabled", "disabled");
  }
}

/** Accept only an operational worker id. Credential-shaped values are rejected. */
export function prepareWorkerId(value: string): string {
  if (typeof value !== "string") {
    throw new OperatingLeaseError("Worker id is not valid", "invalid_worker");
  }
  const trimmed = value.trim();
  if (!WORKER_ID.test(trimmed) || redactSecrets(trimmed) !== trimmed) {
    throw new OperatingLeaseError("Worker id is not valid", "invalid_worker");
  }
  return trimmed;
}

function table(alias: JobAlias): SQL {
  return sql.raw(alias);
}

function planValidSql(alias: JobAlias): SQL {
  const job = table(alias);
  return sql`(
    jsonb_typeof(${job}.result_ref->'plan') = 'object'
    AND jsonb_typeof(${job}.result_ref->'plan'->'summary') = 'string'
    AND char_length(${job}.result_ref->'plan'->>'summary') BETWEEN 1 AND 500
    AND jsonb_typeof(${job}.result_ref->'plan'->'steps') = 'array'
    AND jsonb_array_length(${job}.result_ref->'plan'->'steps') BETWEEN 1 AND 8
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(${job}.result_ref->'plan'->'steps') AS step(value)
      WHERE jsonb_typeof(step.value) <> 'string'
        OR char_length(step.value#>>'{}') NOT BETWEEN 1 AND 200
    )
    AND jsonb_typeof(${job}.result_ref->'plan'->'proposedAction') = 'string'
    AND char_length(${job}.result_ref->'plan'->>'proposedAction') BETWEEN 1 AND 500
    AND (
      ${job}.result_ref->'plan'->'nextAction' IS NULL
      OR jsonb_typeof(${job}.result_ref->'plan'->'nextAction') = 'null'
      OR (
        jsonb_typeof(${job}.result_ref->'plan'->'nextAction') = 'string'
        AND char_length(${job}.result_ref->'plan'->>'nextAction') <= 300
      )
    )
  )`;
}

function recomputedHashSql(alias: JobAlias): SQL {
  const job = table(alias);
  return sql`(
    CASE
      WHEN jsonb_typeof(${job}.result_ref->'plan'->'steps') = 'array'
        AND NOT EXISTS (
          SELECT 1
          FROM jsonb_array_elements(${job}.result_ref->'plan'->'steps') AS step(value)
          WHERE jsonb_typeof(step.value) <> 'string'
        )
      THEN encode(sha256(convert_to(
        '{"summary":' || to_json(${job}.result_ref->'plan'->>'summary')::text
        || ',"steps":' || COALESCE((
          SELECT '[' || string_agg(to_json(elem)::text, ',' ORDER BY ord) || ']'
          FROM jsonb_array_elements_text(${job}.result_ref->'plan'->'steps')
            WITH ORDINALITY AS s(elem, ord)
        ), '[]')
        || ',"proposedAction":' || to_json(${job}.result_ref->'plan'->>'proposedAction')::text
        || ',"nextAction":' || CASE
          WHEN ${job}.result_ref->'plan'->'nextAction' IS NULL
            OR jsonb_typeof(${job}.result_ref->'plan'->'nextAction') = 'null'
          THEN 'null'
          ELSE to_json(${job}.result_ref->'plan'->>'nextAction')::text
        END
        || '}',
        'UTF8'
      )), 'hex')
      ELSE NULL
    END
  )`;
}

function approvalHashSql(alias: JobAlias): SQL {
  const job = table(alias);
  return sql`(
    CASE
      WHEN ${job}.authorization_plan_hash IS NOT NULL
      THEN encode(sha256(convert_to(
        '{"planHash":' || to_json(${job}.authorization_plan_hash)::text
        || ',"proposalVersion":' || to_json(${job}.proposal_version)::text
        || '}',
        'UTF8'
      )), 'hex')
      ELSE NULL
    END
  )`;
}

function internalSafeSql(alias: JobAlias, internalSafeTypes: SQL): SQL {
  const job = table(alias);
  return sql`(
    ${job}.task_type IN (${internalSafeTypes})
    AND ${job}.authorization_policy = 'internal_safe'
  )`;
}

function reviewGateSql(alias: JobAlias, internalSafeTypes: SQL): SQL {
  const job = table(alias);
  const internalSafe = internalSafeSql(alias, internalSafeTypes);
  return sql`(
    (
      ${internalSafe}
      AND ${job}.review_state = 'not_required'
      AND ${job}.approved_proposal_hash IS NULL
    )
    OR
    (
      NOT ${internalSafe}
      AND ${job}.review_state = 'approved'
      AND ${job}.approved_proposal_hash IS NOT NULL
      AND ${job}.approved_proposal_hash = calc.approval_hash
      AND (
        SELECT count(*)
        FROM review_events AS submitted_review
        WHERE submitted_review.entity_type = 'operating_job'
          AND submitted_review.entity_id = ${job}.id
          AND submitted_review.athlete_id = ${job}.athlete_id
          AND submitted_review.event_type = 'submitted'
          AND submitted_review.metadata->>'planHash' IS NOT DISTINCT FROM ${job}.authorization_plan_hash
          AND submitted_review.metadata->>'proposalVersion' IS NOT DISTINCT FROM ${job}.proposal_version::text
      ) = 1
      AND (
        SELECT count(*)
        FROM review_events AS approved_review
        WHERE approved_review.entity_type = 'operating_job'
          AND approved_review.entity_id = ${job}.id
          AND approved_review.athlete_id = ${job}.athlete_id
          AND approved_review.event_type = 'approved'
          AND approved_review.reviewer_id IS NOT NULL
          AND approved_review.metadata->>'planHash' IS NOT DISTINCT FROM ${job}.authorization_plan_hash
          AND approved_review.metadata->>'proposalVersion' IS NOT DISTINCT FROM ${job}.proposal_version::text
          AND approved_review.metadata->>'approvedProposalHash' IS NOT DISTINCT FROM ${job}.approved_proposal_hash
      ) = 1
    )
  )`;
}

function commonIntegritySql(alias: JobAlias, internalSafeTypes: SQL): SQL {
  const job = table(alias);
  return sql`(
    calc.plan_valid
    AND calc.recomputed_hash IS NOT NULL
    AND ${job}.authorization_plan_hash IS NOT NULL
    AND calc.recomputed_hash = ${job}.result_ref->>'planHash'
    AND calc.recomputed_hash = ${job}.authorization_plan_hash
    AND ${job}.proposal_version > 0
    AND EXISTS (
      SELECT 1
      FROM athlete_user_relationships AS owner_rel
      WHERE owner_rel.user_id = ${job}.user_id
        AND owner_rel.athlete_id = ${job}.athlete_id
        AND owner_rel.status = 'active'
    )
    AND EXISTS (
      SELECT 1
      FROM operating_consents AS active_consent
      WHERE active_consent.id = ${job}.consent_id
        AND active_consent.athlete_id = ${job}.athlete_id
        AND active_consent.user_id = ${job}.user_id
        AND active_consent.status = 'active'
    )
    AND ${reviewGateSql(alias, internalSafeTypes)}
  )`;
}

function integrityLateral(alias: JobAlias): SQL {
  return sql`CROSS JOIN LATERAL (
    SELECT
      ${planValidSql(alias)} AS plan_valid,
      ${recomputedHashSql(alias)} AS recomputed_hash,
      ${approvalHashSql(alias)} AS approval_hash
  ) AS calc`;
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

function asInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) return Number(value);
  return null;
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

function readLease(row: Record<string, unknown> | undefined): OperatingExecutionLease | null {
  if (!row) return null;
  const jobId = asText(row.job_id);
  const athleteId = asText(row.athlete_id);
  const workerId = asText(row.worker_id);
  const attempt = asInt(row.attempt);
  const correlationId = asText(row.correlation_id);
  const planHash = asText(row.plan_hash);
  const proposalVersion = asInt(row.proposal_version);
  const claimedAt = asDate(row.claimed_at);
  if (
    !jobId ||
    !athleteId ||
    !workerId ||
    attempt == null ||
    attempt < 1 ||
    !correlationId ||
    !planHash ||
    proposalVersion == null ||
    proposalVersion < 1 ||
    !claimedAt
  ) {
    throw new OperatingLeaseError("Operating job was not claimed", "claim_failed");
  }
  return {
    jobId,
    athleteId,
    workerId,
    attempt,
    correlationId,
    planHash,
    proposalVersion,
    claimedAt,
  };
}

function internalSafeList(): SQL {
  return sql.join(
    INTERNAL_SAFE_TASK_TYPES.map((taskType) => sql`${taskType}`),
    sql`, `,
  );
}

export async function claimNextExecutableOperatingJob(
  db: DbClient,
  input: { workerId: string; now?: Date },
  options: LeaseOptions = {},
): Promise<OperatingExecutionLease | null> {
  assertEnabled(options);
  const workerId = prepareWorkerId(input.workerId);
  const claimAt = input.now ? input.now.toISOString() : null;
  const internalSafeTypes = internalSafeList();
  try {
    const result = await db.execute(sql`
      WITH chosen AS (
        SELECT
          j.id,
          j.athlete_id,
          j.user_id,
          j.consent_id
        FROM operating_jobs AS j
        ${integrityLateral("j")}
        WHERE j.state = 'authorized'
          AND j.locked_by IS NULL
          AND j.attempt_count < j.max_attempts
          AND ${commonIntegritySql("j", internalSafeTypes)}
        ORDER BY j.created_at ASC, j.id ASC
        LIMIT 1
        FOR UPDATE OF j SKIP LOCKED
      ),
      owner_access AS MATERIALIZED (
        SELECT owner_rel.user_id
        FROM athlete_user_relationships AS owner_rel
        WHERE owner_rel.user_id = (SELECT user_id FROM chosen)
          AND owner_rel.athlete_id = (SELECT athlete_id FROM chosen)
          AND owner_rel.status = 'active'
        FOR UPDATE
        LIMIT 1
      ),
      active_consent AS MATERIALIZED (
        SELECT consent.id
        FROM operating_consents AS consent
        WHERE consent.id = (SELECT consent_id FROM chosen)
          AND consent.athlete_id = (SELECT athlete_id FROM chosen)
          AND consent.user_id = (SELECT user_id FROM chosen)
          AND consent.status = 'active'
        FOR UPDATE
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          state = 'running',
          attempt_count = jobs.attempt_count + 1,
          locked_by = ${workerId}::text,
          heartbeat_at = COALESCE(${claimAt}::timestamptz, now()),
          updated_at = COALESCE(${claimAt}::timestamptz, now())
        FROM chosen
        WHERE jobs.id = chosen.id
          AND EXISTS (SELECT 1 FROM owner_access)
          AND EXISTS (SELECT 1 FROM active_consent)
        RETURNING
          jobs.id,
          jobs.athlete_id,
          jobs.attempt_count,
          jobs.correlation_id,
          jobs.authorization_plan_hash,
          jobs.proposal_version,
          jobs.heartbeat_at,
          jobs.locked_by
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
        SELECT
          updated.id,
          updated.athlete_id,
          'authorized',
          'running',
          updated.correlation_id,
          jsonb_build_object(
            'workerId', ${workerId}::text,
            'attempt', updated.attempt_count
          )
        FROM updated_job AS updated
        RETURNING id
      )
      SELECT
        updated.id AS job_id,
        updated.athlete_id,
        updated.locked_by AS worker_id,
        updated.attempt_count AS attempt,
        updated.correlation_id,
        updated.authorization_plan_hash AS plan_hash,
        updated.proposal_version,
        updated.heartbeat_at AS claimed_at,
        (SELECT count(*)::int FROM inserted_event) AS event_count
      FROM updated_job AS updated
    `);
    const [row] = statementRows(result);
    if (!row) return null;
    if (Number(row.event_count) !== 1) {
      throw new OperatingLeaseError("Operating job was not claimed", "claim_failed");
    }
    return readLease(row);
  } catch (error) {
    if (error instanceof OperatingLeaseError) throw error;
    throw new OperatingLeaseError("Operating job was not claimed", "claim_failed");
  }
}

export async function renewOperatingJobLease(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    workerId: string;
    attempt: number;
    now?: Date;
  },
  options: LeaseOptions = {},
): Promise<OperatingExecutionLease> {
  assertEnabled(options);
  const workerId = prepareWorkerId(input.workerId);
  if (!Number.isInteger(input.attempt) || input.attempt < 1) {
    throw new OperatingLeaseError("Execution lease is not active", "lease_lost");
  }
  const renewAt = input.now ? input.now.toISOString() : null;
  const internalSafeTypes = internalSafeList();
  try {
    const result = await db.execute(sql`
      WITH target_job AS (
        SELECT
          job.id,
          job.athlete_id,
          job.user_id,
          job.consent_id,
          job.state,
          job.locked_by,
          job.attempt_count,
          job.correlation_id,
          job.task_type,
          job.authorization_policy,
          job.review_state,
          job.proposal_version,
          job.authorization_plan_hash,
          job.approved_proposal_hash,
          job.result_ref
        FROM operating_jobs AS job
        WHERE job.id = ${input.jobId}::uuid
          AND job.athlete_id = ${input.athleteId}::uuid
        FOR UPDATE
      ),
      owner_access AS MATERIALIZED (
        SELECT owner_rel.user_id
        FROM athlete_user_relationships AS owner_rel
        WHERE owner_rel.user_id = (SELECT user_id FROM target_job)
          AND owner_rel.athlete_id = (SELECT athlete_id FROM target_job)
          AND owner_rel.status = 'active'
        FOR UPDATE
        LIMIT 1
      ),
      active_consent AS MATERIALIZED (
        SELECT consent.id
        FROM operating_consents AS consent
        WHERE consent.id = (SELECT consent_id FROM target_job)
          AND consent.athlete_id = (SELECT athlete_id FROM target_job)
          AND consent.user_id = (SELECT user_id FROM target_job)
          AND consent.status = 'active'
        FOR UPDATE
      ),
      decision AS (
        SELECT
          job.id,
          (
            job.state = 'running'
            AND job.locked_by = ${workerId}::text
            AND job.attempt_count = ${input.attempt}::int
            AND EXISTS (SELECT 1 FROM owner_access)
            AND EXISTS (SELECT 1 FROM active_consent)
            AND ${commonIntegritySql("job", internalSafeTypes)}
          ) AS renewable
        FROM target_job AS job
        ${integrityLateral("job")}
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          heartbeat_at = COALESCE(${renewAt}::timestamptz, now()),
          updated_at = COALESCE(${renewAt}::timestamptz, now())
        FROM decision
        WHERE jobs.id = decision.id
          AND decision.renewable
        RETURNING
          jobs.id,
          jobs.athlete_id,
          jobs.attempt_count,
          jobs.correlation_id,
          jobs.authorization_plan_hash,
          jobs.proposal_version,
          jobs.heartbeat_at,
          jobs.locked_by
      )
      SELECT
        updated.id AS job_id,
        updated.athlete_id,
        updated.locked_by AS worker_id,
        updated.attempt_count AS attempt,
        updated.correlation_id,
        updated.authorization_plan_hash AS plan_hash,
        updated.proposal_version,
        updated.heartbeat_at AS claimed_at
      FROM updated_job AS updated
    `);
    const lease = readLease(statementRows(result)[0]);
    if (!lease || lease.workerId !== workerId || lease.attempt !== input.attempt) {
      throw new OperatingLeaseError("Execution lease is not active", "lease_lost");
    }
    return lease;
  } catch (error) {
    if (error instanceof OperatingLeaseError) throw error;
    throw new OperatingLeaseError("Execution lease is not active", "lease_lost");
  }
}
