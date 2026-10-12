import { and, eq, sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingJobs } from "@/db/schema";
import { operatingJobsEnabled } from "./policy";
import type { OperatingJobRow } from "./planning";

/**
 * Durable authorization decision. One statement locks the job, checks the
 * stored user, the current relationship, and the current consent, then
 * recomputes the plan hash and stores it only when it matches the hash the
 * caller reviewed. Neon HTTP runs one statement as one transaction, so this
 * does not use a transaction callback.
 *
 * The recomputed hash is SHA-256 over the same canonical JSON as
 * operatingPlanHash: summary, steps, proposedAction, nextAction.
 */
export class OperatingAuthorizationError extends Error {
  readonly code:
    | "disabled"
    | "not_found"
    | "unauthorized_actor"
    | "unauthorized_athlete"
    | "consent_inactive"
    | "invalid_state"
    | "invalid_plan"
    | "stale_authorization"
    | "authorization_conflict"
    | "authorization_failed";

  constructor(message: string, code: OperatingAuthorizationError["code"]) {
    super(message);
    this.name = "OperatingAuthorizationError";
    this.code = code;
  }
}

export type AuthorizationOptions = {
  env?: Record<string, string | undefined>;
};

type AuthorizationGate = {
  jobCount: number;
  actorCount: number;
  consentCount: number;
  updatedCount: number;
  planValid: boolean;
  priorState: string | null;
  jobUserId: string | null;
  priorAuthHash: string | null;
  storedPlanHash: string | null;
  recomputedHash: string | null;
};

function assertEnabled(options: AuthorizationOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingAuthorizationError("Operating jobs are disabled", "disabled");
  }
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

function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readGate(result: unknown): AuthorizationGate {
  const [row] = statementRows(result);
  if (!row) {
    throw new OperatingAuthorizationError("Operating job was not authorized", "authorization_failed");
  }
  const jobCount = Number(row.job_count ?? Number.NaN);
  const actorCount = Number(row.actor_count ?? Number.NaN);
  const consentCount = Number(row.consent_count ?? Number.NaN);
  const updatedCount = Number(row.updated_count ?? Number.NaN);
  if (![jobCount, actorCount, consentCount, updatedCount].every(Number.isFinite)) {
    throw new OperatingAuthorizationError("Operating job was not authorized", "authorization_failed");
  }
  return {
    jobCount,
    actorCount,
    consentCount,
    updatedCount,
    planValid: asBool(row.plan_valid),
    priorState: asText(row.prior_state),
    jobUserId: asText(row.job_user_id),
    priorAuthHash: asText(row.prior_auth_hash),
    storedPlanHash: asText(row.stored_plan_hash),
    recomputedHash: asText(row.recomputed_hash),
  };
}

function hashesAgree(gate: AuthorizationGate, expectedPlanHash: string): boolean {
  return (
    gate.planValid &&
    gate.recomputedHash === expectedPlanHash &&
    gate.storedPlanHash === expectedPlanHash &&
    gate.priorAuthHash === expectedPlanHash
  );
}

async function loadJob(
  db: DbClient,
  jobId: string,
  athleteId: string,
): Promise<OperatingJobRow | undefined> {
  const [job] = await db
    .select()
    .from(operatingJobs)
    .where(and(eq(operatingJobs.id, jobId), eq(operatingJobs.athleteId, athleteId)))
    .limit(1);
  return job;
}

export async function authorizeOperatingJob(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    actorUserId: string;
    expectedPlanHash: string;
  },
  options: AuthorizationOptions = {},
): Promise<OperatingJobRow> {
  assertEnabled(options);
  const expectedPlanHash = input.expectedPlanHash;

  let gate: AuthorizationGate;
  try {
    const result = await db.execute(sql`
      WITH target_job AS (
        SELECT
          id,
          athlete_id,
          user_id,
          consent_id,
          state,
          correlation_id,
          proposal_version,
          authorization_plan_hash,
          result_ref
        FROM operating_jobs
        WHERE id = ${input.jobId}::uuid
          AND athlete_id = ${input.athleteId}::uuid
        FOR UPDATE
      ),
      hashed AS (
        SELECT
          job.*,
          job.result_ref->>'planHash' AS stored_plan_hash,
          (
            jsonb_typeof(job.result_ref->'plan') = 'object'
            AND jsonb_typeof(job.result_ref->'plan'->'summary') = 'string'
            AND char_length(job.result_ref->'plan'->>'summary') BETWEEN 1 AND 500
            AND jsonb_typeof(job.result_ref->'plan'->'steps') = 'array'
            AND jsonb_array_length(job.result_ref->'plan'->'steps') BETWEEN 1 AND 8
            AND NOT EXISTS (
              SELECT 1
              FROM jsonb_array_elements(job.result_ref->'plan'->'steps') AS step(value)
              WHERE jsonb_typeof(step.value) <> 'string'
                OR char_length(step.value#>>'{}') NOT BETWEEN 1 AND 200
            )
            AND jsonb_typeof(job.result_ref->'plan'->'proposedAction') = 'string'
            AND char_length(job.result_ref->'plan'->>'proposedAction') BETWEEN 1 AND 500
            AND (
              job.result_ref->'plan'->'nextAction' IS NULL
              OR jsonb_typeof(job.result_ref->'plan'->'nextAction') = 'null'
              OR (
                jsonb_typeof(job.result_ref->'plan'->'nextAction') = 'string'
                AND char_length(job.result_ref->'plan'->>'nextAction') <= 300
              )
            )
          ) AS plan_valid,
          CASE
            WHEN jsonb_typeof(job.result_ref->'plan'->'steps') = 'array'
              AND NOT EXISTS (
                SELECT 1
                FROM jsonb_array_elements(job.result_ref->'plan'->'steps') AS step(value)
                WHERE jsonb_typeof(step.value) <> 'string'
              )
            THEN encode(sha256(convert_to(
              '{"summary":' || to_json(job.result_ref->'plan'->>'summary')::text
              || ',"steps":' || COALESCE((
                SELECT '[' || string_agg(to_json(elem)::text, ',' ORDER BY ord) || ']'
                FROM jsonb_array_elements_text(job.result_ref->'plan'->'steps')
                  WITH ORDINALITY AS s(elem, ord)
              ), '[]')
              || ',"proposedAction":' || to_json(job.result_ref->'plan'->>'proposedAction')::text
              || ',"nextAction":' || CASE
                WHEN job.result_ref->'plan'->'nextAction' IS NULL
                  OR jsonb_typeof(job.result_ref->'plan'->'nextAction') = 'null'
                THEN 'null'
                ELSE to_json(job.result_ref->'plan'->>'nextAction')::text
              END
              || '}',
              'UTF8'
            )), 'hex')
            ELSE NULL
          END AS recomputed_hash
        FROM target_job AS job
      ),
      authorized_actor AS MATERIALIZED (
        SELECT user_id, athlete_id
        FROM athlete_user_relationships
        WHERE user_id = (SELECT user_id FROM target_job)
          AND athlete_id = (SELECT athlete_id FROM target_job)
          AND user_id = ${input.actorUserId}::uuid
          AND status = 'active'
        FOR UPDATE
        LIMIT 1
      ),
      active_consent AS MATERIALIZED (
        SELECT id
        FROM operating_consents
        WHERE id = (SELECT consent_id FROM target_job)
          AND athlete_id = (SELECT athlete_id FROM target_job)
          AND user_id = (SELECT user_id FROM target_job)
          AND user_id = ${input.actorUserId}::uuid
          AND status = 'active'
        FOR UPDATE
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          state = 'authorized',
          authorization_plan_hash = h.recomputed_hash,
          heartbeat_at = now(),
          updated_at = now()
        FROM hashed AS h
        WHERE jobs.id = h.id
          AND h.state = 'awaiting_authorization'
          AND h.plan_valid
          AND h.recomputed_hash = ${expectedPlanHash}
          AND h.stored_plan_hash = h.recomputed_hash
          AND h.user_id = ${input.actorUserId}::uuid
          AND EXISTS (SELECT 1 FROM authorized_actor)
          AND EXISTS (SELECT 1 FROM active_consent)
        RETURNING jobs.id, jobs.athlete_id, jobs.correlation_id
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
          'awaiting_authorization',
          'authorized',
          updated.correlation_id,
          jsonb_build_object(
            'planHash', h.recomputed_hash,
            'actorUserId', h.user_id,
            'proposalVersion', h.proposal_version
          )
        FROM updated_job AS updated
        JOIN hashed AS h ON h.id = updated.id
        RETURNING id
      )
      SELECT
        (SELECT count(*)::int FROM target_job) AS job_count,
        (SELECT count(*)::int FROM authorized_actor) AS actor_count,
        (SELECT count(*)::int FROM active_consent) AS consent_count,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count,
        (SELECT plan_valid FROM hashed) AS plan_valid,
        (SELECT state FROM target_job) AS prior_state,
        (SELECT user_id FROM target_job) AS job_user_id,
        (SELECT authorization_plan_hash FROM target_job) AS prior_auth_hash,
        (SELECT stored_plan_hash FROM hashed) AS stored_plan_hash,
        (SELECT recomputed_hash FROM hashed) AS recomputed_hash
    `);
    gate = readGate(result);
  } catch (error) {
    if (error instanceof OperatingAuthorizationError) throw error;
    throw new OperatingAuthorizationError("Operating job was not authorized", "authorization_failed");
  }

  if (gate.jobCount < 1) {
    throw new OperatingAuthorizationError("Operating job was not found", "not_found");
  }
  if (!gate.jobUserId || gate.jobUserId !== input.actorUserId) {
    throw new OperatingAuthorizationError(
      "Actor is not allowed to authorize this job",
      "unauthorized_actor",
    );
  }
  if (gate.actorCount < 1) {
    throw new OperatingAuthorizationError("Athlete access is not active", "unauthorized_athlete");
  }
  if (gate.consentCount < 1) {
    throw new OperatingAuthorizationError(
      "Consent is not active for this athlete",
      "consent_inactive",
    );
  }
  if (gate.updatedCount > 0) {
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job || job.authorizationPlanHash !== expectedPlanHash) {
      throw new OperatingAuthorizationError("Operating job was not authorized", "authorization_failed");
    }
    return job;
  }
  if (gate.priorState === "awaiting_authorization" || gate.priorState === "authorized") {
    if (!gate.planValid) {
      throw new OperatingAuthorizationError("Proposal is not valid", "invalid_plan");
    }
    if (gate.priorState === "authorized") {
      if (hashesAgree(gate, expectedPlanHash)) {
        const job = await loadJob(db, input.jobId, input.athleteId);
        if (!job) {
          throw new OperatingAuthorizationError(
            "Operating job was not authorized",
            "authorization_failed",
          );
        }
        return job;
      }
      throw new OperatingAuthorizationError(
        "Authorization hash does not match",
        "authorization_conflict",
      );
    }
    throw new OperatingAuthorizationError(
      "Proposal hash does not match the stored proposal",
      "stale_authorization",
    );
  }
  throw new OperatingAuthorizationError(
    "Operating job is not in the required state",
    "invalid_state",
  );
}
