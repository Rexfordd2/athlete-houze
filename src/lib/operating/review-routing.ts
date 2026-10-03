import { and, eq, sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingJobs } from "@/db/schema";
import { authorizationPolicyFor, operatingJobsEnabled } from "./policy";
import type { OperatingJobRow } from "./planning";
import { operatingReviewApprovalHash } from "./review-decision";
import { INTERNAL_SAFE_TASK_TYPES } from "./types";

/**
 * Post-authorization routing. Sensitive tasks move to awaiting_review and
 * submit one review_events row. Internal-safe tasks stay authorized.
 * An already approved sensitive job stays authorized when its approval hash
 * still matches the authorized plan. Access, consent, and the authorized plan
 * hash are checked in the same statement. Neon HTTP runs one statement as one
 * transaction, so this does not use a transaction callback.
 *
 * The recomputed hash matches operatingPlanHash: summary, steps,
 * proposedAction, nextAction. The approval hash matches
 * operatingReviewApprovalHash.
 */
export class OperatingRoutingError extends Error {
  readonly code:
    | "disabled"
    | "not_found"
    | "unauthorized_athlete"
    | "consent_inactive"
    | "invalid_state"
    | "invalid_plan"
    | "stale_authorization"
    | "stale_review"
    | "routing_failed";

  constructor(message: string, code: OperatingRoutingError["code"]) {
    super(message);
    this.name = "OperatingRoutingError";
    this.code = code;
  }
}

export type RoutingOptions = {
  env?: Record<string, string | undefined>;
};

type RoutingGate = {
  jobCount: number;
  actorCount: number;
  consentCount: number;
  updatedCount: number;
  planValid: boolean;
  integrityOk: boolean;
  internalSafe: boolean;
  priorState: string | null;
  priorReviewState: string | null;
  approvedProposalHash: string | null;
  authorizationPlanHash: string | null;
  proposalVersion: number | null;
};

/**
 * Internal-safe only when the stored policy and the current task policy
 * both say internal_safe. Any human-review classification wins.
 */
export function effectiveAuthorizationPolicy(
  taskType: string,
  storedPolicy: string | null,
): "internal_safe" | "human_review_required" {
  const current = authorizationPolicyFor(taskType);
  if (current === "internal_safe" && storedPolicy === "internal_safe") {
    return "internal_safe";
  }
  return "human_review_required";
}

function assertEnabled(options: RoutingOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingRoutingError("Operating jobs are disabled", "disabled");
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

function asInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) return Number(value);
  return null;
}

function approvalStillCleared(gate: RoutingGate): boolean {
  if (!gate.integrityOk || !gate.authorizationPlanHash || !gate.approvedProposalHash) return false;
  if (gate.proposalVersion == null || gate.proposalVersion < 1) return false;
  return (
    gate.approvedProposalHash ===
    operatingReviewApprovalHash({
      planHash: gate.authorizationPlanHash,
      proposalVersion: gate.proposalVersion,
    })
  );
}

function readGate(result: unknown): RoutingGate {
  const [row] = statementRows(result);
  if (!row) {
    throw new OperatingRoutingError("Operating job was not routed", "routing_failed");
  }
  const jobCount = Number(row.job_count ?? Number.NaN);
  const actorCount = Number(row.actor_count ?? Number.NaN);
  const consentCount = Number(row.consent_count ?? Number.NaN);
  const updatedCount = Number(row.updated_count ?? Number.NaN);
  if (![jobCount, actorCount, consentCount, updatedCount].every(Number.isFinite)) {
    throw new OperatingRoutingError("Operating job was not routed", "routing_failed");
  }
  return {
    jobCount,
    actorCount,
    consentCount,
    updatedCount,
    planValid: asBool(row.plan_valid),
    integrityOk: asBool(row.integrity_ok),
    internalSafe: asBool(row.internal_safe),
    priorState: asText(row.prior_state),
    priorReviewState: asText(row.prior_review_state),
    approvedProposalHash: asText(row.approved_proposal_hash),
    authorizationPlanHash: asText(row.authorization_plan_hash),
    proposalVersion: asInt(row.proposal_version),
  };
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

export async function routeAuthorizedOperatingJob(
  db: DbClient,
  input: { jobId: string; athleteId: string },
  options: RoutingOptions = {},
): Promise<OperatingJobRow> {
  assertEnabled(options);
  const internalSafeTypes = sql.join(
    INTERNAL_SAFE_TASK_TYPES.map((taskType) => sql`${taskType}`),
    sql`, `,
  );

  let gate: RoutingGate;
  try {
    const result = await db.execute(sql`
      WITH target_job AS (
        SELECT
          id,
          athlete_id,
          user_id,
          consent_id,
          state,
          task_type,
          authorization_policy,
          review_state,
          correlation_id,
          proposal_version,
          authorization_plan_hash,
          approved_proposal_hash,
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
          AND status = 'active'
        FOR UPDATE
      ),
      route_decision AS (
        SELECT
          h.*,
          (
            h.plan_valid
            AND h.recomputed_hash IS NOT NULL
            AND h.authorization_plan_hash IS NOT NULL
            AND h.recomputed_hash = h.stored_plan_hash
            AND h.recomputed_hash = h.authorization_plan_hash
            AND EXISTS (SELECT 1 FROM authorized_actor)
            AND EXISTS (SELECT 1 FROM active_consent)
          ) AS integrity_ok,
          (
            h.task_type IN (${internalSafeTypes})
            AND h.authorization_policy = 'internal_safe'
          ) AS internal_safe
        FROM hashed AS h
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          state = 'awaiting_review',
          review_state = 'awaiting_review',
          heartbeat_at = now(),
          updated_at = now()
        FROM route_decision AS d
        WHERE jobs.id = d.id
          AND d.integrity_ok
          AND NOT d.internal_safe
          AND d.state = 'authorized'
          AND d.review_state IS DISTINCT FROM 'approved'
        RETURNING jobs.id, jobs.athlete_id, jobs.correlation_id
      ),
      inserted_operating_event AS (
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
          'awaiting_review',
          updated.correlation_id,
          jsonb_build_object(
            'reason', 'human_review_required',
            'planHash', d.recomputed_hash,
            'proposalVersion', d.proposal_version
          )
        FROM updated_job AS updated
        JOIN route_decision AS d ON d.id = updated.id
        RETURNING id
      ),
      inserted_review AS (
        INSERT INTO review_events (
          entity_type,
          entity_id,
          athlete_id,
          reviewer_id,
          reviewer_label,
          event_type,
          reason,
          metadata
        )
        SELECT
          'operating_job',
          updated.id,
          updated.athlete_id,
          NULL,
          NULL,
          'submitted',
          'human_review_required',
          jsonb_build_object(
            'taskType', d.task_type,
            'planHash', d.recomputed_hash,
            'proposalVersion', d.proposal_version,
            'correlationId', updated.correlation_id
          )
        FROM updated_job AS updated
        JOIN route_decision AS d ON d.id = updated.id
        RETURNING id
      )
      SELECT
        (SELECT count(*)::int FROM target_job) AS job_count,
        (SELECT count(*)::int FROM authorized_actor) AS actor_count,
        (SELECT count(*)::int FROM active_consent) AS consent_count,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_operating_event) AS operating_event_count,
        (SELECT count(*)::int FROM inserted_review) AS review_count,
        (SELECT plan_valid FROM route_decision) AS plan_valid,
        (SELECT integrity_ok FROM route_decision) AS integrity_ok,
        (SELECT internal_safe FROM route_decision) AS internal_safe,
        (SELECT state FROM target_job) AS prior_state,
        (SELECT review_state FROM target_job) AS prior_review_state,
        (SELECT approved_proposal_hash FROM target_job) AS approved_proposal_hash,
        (SELECT authorization_plan_hash FROM target_job) AS authorization_plan_hash,
        (SELECT proposal_version FROM target_job) AS proposal_version
    `);
    gate = readGate(result);
  } catch (error) {
    if (error instanceof OperatingRoutingError) throw error;
    throw new OperatingRoutingError("Operating job was not routed", "routing_failed");
  }

  if (gate.jobCount < 1) {
    throw new OperatingRoutingError("Operating job was not found", "not_found");
  }
  if (gate.actorCount < 1) {
    throw new OperatingRoutingError("Athlete access is not active", "unauthorized_athlete");
  }
  if (gate.consentCount < 1) {
    throw new OperatingRoutingError("Consent is not active for this athlete", "consent_inactive");
  }
  if (gate.updatedCount > 0) {
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job) {
      throw new OperatingRoutingError("Operating job was not routed", "routing_failed");
    }
    return job;
  }
  if (gate.priorState === "authorized" && gate.priorReviewState === "approved") {
    if (!approvalStillCleared(gate)) {
      throw new OperatingRoutingError(
        "Approved review does not match the authorized proposal",
        "stale_review",
      );
    }
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job) {
      throw new OperatingRoutingError("Operating job was not routed", "routing_failed");
    }
    return job;
  }
  if (!gate.integrityOk) {
    if (!gate.planValid) {
      throw new OperatingRoutingError("Proposal is not valid", "invalid_plan");
    }
    throw new OperatingRoutingError(
      "Authorized proposal hash does not match the stored proposal",
      "stale_authorization",
    );
  }
  if (gate.priorState === "authorized" && gate.internalSafe) {
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job) {
      throw new OperatingRoutingError("Operating job was not routed", "routing_failed");
    }
    return job;
  }
  if (gate.priorState === "awaiting_review") {
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job) {
      throw new OperatingRoutingError("Operating job was not routed", "routing_failed");
    }
    return job;
  }
  throw new OperatingRoutingError("Operating job is not in the required state", "invalid_state");
}
