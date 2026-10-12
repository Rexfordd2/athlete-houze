import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingJobs, reviewEvents } from "@/db/schema";
import type { OperatingJobRow } from "./planning";
import { operatingJobsEnabled } from "./policy";
import { redactSecrets } from "./redact";
import { INTERNAL_SAFE_TASK_TYPES } from "./types";

/**
 * Persistence-only human review decisions.
 *
 * This module does not validate a Clerk session or the operator credential.
 * Any future API or server action that invokes approveOperatingJob or
 * rejectOperatingJob MUST:
 * 1. authenticate the current user
 * 2. pass requireAuthenticatedOperator()
 * 3. use the resulting internal user id as reviewerUserId
 * 4. then call the persistence function
 * Do not accept reviewerUserId from an untrusted client.
 *
 * Approval and rejection each run as one statement. Neon HTTP commits one
 * statement atomically, so correctness does not use a transaction callback.
 * The approval hash is SHA-256 of {"planHash","proposalVersion"} and must
 * match operatingReviewApprovalHash.
 */
export class OperatingReviewError extends Error {
  readonly code:
    | "disabled"
    | "not_found"
    | "unauthorized_athlete"
    | "unauthorized_reviewer"
    | "reviewer_inactive"
    | "consent_inactive"
    | "review_request_invalid"
    | "review_not_required"
    | "invalid_state"
    | "invalid_plan"
    | "invalid_reason"
    | "stale_review"
    | "review_conflict"
    | "decision_failed";

  constructor(message: string, code: OperatingReviewError["code"]) {
    super(message);
    this.name = "OperatingReviewError";
    this.code = code;
  }
}

export type ReviewDecisionOptions = {
  env?: Record<string, string | undefined>;
};

type DecisionMode = "approve" | "reject";

type DecisionGate = {
  jobCount: number;
  ownerCount: number;
  consentCount: number;
  reviewerCount: number;
  reviewerStatus: string | null;
  reviewerIsOwner: boolean;
  reviewerRelCount: number;
  submittedCount: number;
  planValid: boolean;
  expectedAgrees: boolean;
  reviewRequired: boolean;
  updatedCount: number;
  priorState: string | null;
  priorReviewState: string | null;
  proposalVersion: number | null;
  authorizationPlanHash: string | null;
  approvalHash: string | null;
  storedApprovalHash: string | null;
  approvedCount: number;
  approvedReviewer: string | null;
  rejectedCount: number;
  rejectedReviewer: string | null;
  rejectedReason: string | null;
  storedErrorMessage: string | null;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function operatingReviewApprovalCanonical(input: {
  planHash: string;
  proposalVersion: number;
}): string {
  return JSON.stringify({
    planHash: input.planHash,
    proposalVersion: input.proposalVersion,
  });
}

/** Binds the full authorized plan hash and the proposal version. */
export function operatingReviewApprovalHash(input: {
  planHash: string;
  proposalVersion: number;
}): string {
  return createHash("sha256").update(operatingReviewApprovalCanonical(input)).digest("hex");
}

function assertEnabled(options: ReviewDecisionOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingReviewError("Operating jobs are disabled", "disabled");
  }
}

function normalizeUserId(value: string, code: OperatingReviewError["code"]): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw new OperatingReviewError(
      code === "not_found" ? "Operating job was not found" : "Reviewer is not allowed to decide this job",
      code,
    );
  }
  return value.toLowerCase();
}

export function sanitizeOperatingRejectionReason(reason: string): string {
  if (typeof reason !== "string") {
    throw new OperatingReviewError("Rejection reason is not valid", "invalid_reason");
  }
  const redacted = redactSecrets(reason);
  if (typeof redacted !== "string") {
    throw new OperatingReviewError("Rejection reason is not valid", "invalid_reason");
  }
  const trimmed = redacted.trim();
  if (trimmed.length < 1 || trimmed.length > 300) {
    throw new OperatingReviewError("Rejection reason is not valid", "invalid_reason");
  }
  return trimmed;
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

function readGate(result: unknown): DecisionGate {
  const [row] = statementRows(result);
  if (!row) {
    throw new OperatingReviewError("Operating review was not recorded", "decision_failed");
  }
  const jobCount = Number(row.job_count ?? Number.NaN);
  const ownerCount = Number(row.owner_count ?? Number.NaN);
  const consentCount = Number(row.consent_count ?? Number.NaN);
  const reviewerCount = Number(row.reviewer_count ?? Number.NaN);
  const reviewerRelCount = Number(row.reviewer_rel_count ?? Number.NaN);
  const submittedCount = Number(row.submitted_count ?? Number.NaN);
  const updatedCount = Number(row.updated_count ?? Number.NaN);
  const approvedCount = Number(row.approved_count ?? Number.NaN);
  const rejectedCount = Number(row.rejected_count ?? Number.NaN);
  if (
    ![
      jobCount,
      ownerCount,
      consentCount,
      reviewerCount,
      reviewerRelCount,
      submittedCount,
      updatedCount,
      approvedCount,
      rejectedCount,
    ].every(Number.isFinite)
  ) {
    throw new OperatingReviewError("Operating review was not recorded", "decision_failed");
  }
  return {
    jobCount,
    ownerCount,
    consentCount,
    reviewerCount,
    reviewerStatus: asText(row.reviewer_status),
    reviewerIsOwner: asBool(row.reviewer_is_owner),
    reviewerRelCount,
    submittedCount,
    planValid: asBool(row.plan_valid),
    expectedAgrees: asBool(row.expected_agrees),
    reviewRequired: asBool(row.review_required),
    updatedCount,
    priorState: asText(row.prior_state),
    priorReviewState: asText(row.prior_review_state),
    proposalVersion: asInt(row.proposal_version),
    authorizationPlanHash: asText(row.authorization_plan_hash),
    approvalHash: asText(row.approval_hash),
    storedApprovalHash: asText(row.stored_approval_hash),
    approvedCount,
    approvedReviewer: asText(row.approved_reviewer),
    rejectedCount,
    rejectedReviewer: asText(row.rejected_reviewer),
    rejectedReason: asText(row.rejected_reason),
    storedErrorMessage: asText(row.stored_error_message),
  };
}

function sameReviewer(stored: string | null, reviewerUserId: string): boolean {
  return stored?.toLowerCase() === reviewerUserId;
}

function decisionShape(state: string | null, reviewState: string | null): boolean {
  return (
    (state === "awaiting_review" && reviewState === "awaiting_review") ||
    (state === "authorized" && reviewState === "approved") ||
    (state === "cancelled" && reviewState === "rejected")
  );
}

function classify(
  gate: DecisionGate,
  mode: DecisionMode,
  reviewerUserId: string,
  sanitizedReason: string | null,
): "updated" | "replay" {
  if (gate.jobCount < 1) {
    throw new OperatingReviewError("Operating job was not found", "not_found");
  }
  if (gate.reviewerIsOwner || gate.reviewerCount < 1) {
    throw new OperatingReviewError("Reviewer is not allowed to decide this job", "unauthorized_reviewer");
  }
  if (gate.reviewerStatus !== "active") {
    throw new OperatingReviewError("Reviewer account is not active", "reviewer_inactive");
  }
  if (gate.reviewerRelCount < 1) {
    throw new OperatingReviewError("Reviewer is not allowed to decide this job", "unauthorized_reviewer");
  }
  if (gate.ownerCount < 1) {
    throw new OperatingReviewError("Athlete access is not active", "unauthorized_athlete");
  }
  if (gate.consentCount < 1) {
    throw new OperatingReviewError("Consent is not active for this athlete", "consent_inactive");
  }
  if (!gate.reviewRequired) {
    throw new OperatingReviewError("Operating job does not require human review", "review_not_required");
  }
  if (gate.updatedCount > 0) return "updated";
  if (!decisionShape(gate.priorState, gate.priorReviewState)) {
    throw new OperatingReviewError("Operating job is not awaiting review", "invalid_state");
  }
  if (!gate.planValid) {
    throw new OperatingReviewError("Proposal is not valid", "invalid_plan");
  }
  if (!gate.expectedAgrees) {
    throw new OperatingReviewError("Review target does not match the authorized proposal", "stale_review");
  }
  if (gate.submittedCount !== 1) {
    throw new OperatingReviewError("Submitted review request is not valid", "review_request_invalid");
  }
  if (
    (mode === "approve" && gate.priorState === "cancelled" && gate.priorReviewState === "rejected") ||
    (mode === "reject" && gate.priorState === "authorized" && gate.priorReviewState === "approved")
  ) {
    throw new OperatingReviewError("Operating review already has a decision", "review_conflict");
  }
  if (mode === "approve" && gate.priorState === "authorized" && gate.priorReviewState === "approved") {
    const jsHash =
      gate.authorizationPlanHash && gate.proposalVersion
        ? operatingReviewApprovalHash({
            planHash: gate.authorizationPlanHash,
            proposalVersion: gate.proposalVersion,
          })
        : null;
    if (
      gate.approvedCount === 1 &&
      sameReviewer(gate.approvedReviewer, reviewerUserId) &&
      gate.storedApprovalHash &&
      gate.approvalHash &&
      jsHash &&
      gate.storedApprovalHash === gate.approvalHash &&
      gate.approvalHash === jsHash
    ) {
      return "replay";
    }
    if (gate.approvedCount >= 1 && !sameReviewer(gate.approvedReviewer, reviewerUserId)) {
      throw new OperatingReviewError("Operating review already has a decision", "review_conflict");
    }
    throw new OperatingReviewError("Review target does not match the authorized proposal", "stale_review");
  }
  if (mode === "reject" && gate.priorState === "cancelled" && gate.priorReviewState === "rejected") {
    if (
      gate.rejectedCount === 1 &&
      sameReviewer(gate.rejectedReviewer, reviewerUserId) &&
      sanitizedReason &&
      gate.rejectedReason === sanitizedReason &&
      gate.storedErrorMessage === sanitizedReason &&
      gate.storedApprovalHash == null
    ) {
      return "replay";
    }
    throw new OperatingReviewError("Operating review already has a decision", "review_conflict");
  }
  throw new OperatingReviewError("Operating job is not awaiting review", "invalid_state");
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

async function decide(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    reviewerUserId: string;
    expectedPlanHash: string;
    expectedProposalVersion: number;
    reason?: string;
  },
  mode: DecisionMode,
  options: ReviewDecisionOptions,
): Promise<OperatingJobRow> {
  assertEnabled(options);
  const jobId = normalizeUserId(input.jobId, "not_found");
  const athleteId = normalizeUserId(input.athleteId, "not_found");
  const reviewerUserId = normalizeUserId(input.reviewerUserId, "unauthorized_reviewer");
  if (typeof input.expectedPlanHash !== "string" || !Number.isInteger(input.expectedProposalVersion)) {
    throw new OperatingReviewError("Review target does not match the authorized proposal", "stale_review");
  }
  if (input.expectedProposalVersion < 1) {
    throw new OperatingReviewError("Review target does not match the authorized proposal", "stale_review");
  }
  const sanitizedReason = mode === "reject" ? sanitizeOperatingRejectionReason(input.reason ?? "") : null;
  const internalSafeTypes = sql.join(
    INTERNAL_SAFE_TASK_TYPES.map((taskType) => sql`${taskType}`),
    sql`, `,
  );

  let gate: DecisionGate;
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
          error_code,
          error_message,
          result_ref
        FROM operating_jobs
        WHERE id = ${jobId}::uuid
          AND athlete_id = ${athleteId}::uuid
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
      owner_access AS MATERIALIZED (
        SELECT user_id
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
      reviewer_user AS MATERIALIZED (
        SELECT id, account_status::text AS account_status
        FROM users
        WHERE id = ${reviewerUserId}::uuid
        FOR UPDATE
      ),
      reviewer_access AS MATERIALIZED (
        SELECT user_id
        FROM athlete_user_relationships
        WHERE user_id = ${reviewerUserId}::uuid
          AND athlete_id = (SELECT athlete_id FROM target_job)
          AND status = 'active'
          AND relationship_type = 'authorized_operator'
          AND user_id IS DISTINCT FROM (SELECT user_id FROM target_job)
        FOR UPDATE
        LIMIT 1
      ),
      submitted_review AS MATERIALIZED (
        SELECT id
        FROM review_events
        WHERE entity_type = 'operating_job'
          AND entity_id = (SELECT id FROM target_job)
          AND athlete_id = (SELECT athlete_id FROM target_job)
          AND event_type = 'submitted'
          AND metadata->>'planHash' IS NOT DISTINCT FROM (SELECT authorization_plan_hash FROM target_job)
          AND metadata->>'proposalVersion' IS NOT DISTINCT FROM (SELECT proposal_version::text FROM target_job)
        FOR UPDATE
      ),
      decision AS (
        SELECT
          h.*,
          (
            h.plan_valid
            AND h.recomputed_hash IS NOT NULL
            AND h.authorization_plan_hash IS NOT NULL
            AND h.recomputed_hash = h.stored_plan_hash
            AND h.recomputed_hash = h.authorization_plan_hash
            AND h.proposal_version > 0
            AND h.authorization_plan_hash = ${input.expectedPlanHash}::text
            AND h.proposal_version = ${input.expectedProposalVersion}::int
          ) AS expected_agrees,
          (
            NOT (
              h.task_type IN (${internalSafeTypes})
              AND h.authorization_policy = 'internal_safe'
            )
          ) AS review_required,
          CASE
            WHEN h.authorization_plan_hash IS NOT NULL
            THEN encode(sha256(convert_to(
              '{"planHash":' || to_json(h.authorization_plan_hash)::text
              || ',"proposalVersion":' || to_json(h.proposal_version)::text
              || '}',
              'UTF8'
            )), 'hex')
            ELSE NULL
          END AS approval_hash
        FROM hashed AS h
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          state = CASE WHEN ${mode}::text = 'approve' THEN 'authorized' ELSE 'cancelled' END,
          review_state = CASE WHEN ${mode}::text = 'approve' THEN 'approved' ELSE 'rejected' END,
          approved_proposal_hash = CASE
            WHEN ${mode}::text = 'approve' THEN d.approval_hash
            ELSE jobs.approved_proposal_hash
          END,
          error_code = CASE
            WHEN ${mode}::text = 'approve' THEN jobs.error_code
            ELSE 'review_rejected'
          END,
          error_message = CASE
            WHEN ${mode}::text = 'approve' THEN jobs.error_message
            ELSE ${sanitizedReason}::text
          END,
          heartbeat_at = now(),
          updated_at = now()
        FROM decision AS d
        WHERE jobs.id = d.id
          AND ${mode}::text IN ('approve', 'reject')
          AND d.expected_agrees
          AND d.review_required
          AND d.state = 'awaiting_review'
          AND d.review_state = 'awaiting_review'
          AND d.approved_proposal_hash IS NULL
          AND EXISTS (SELECT 1 FROM owner_access)
          AND EXISTS (SELECT 1 FROM active_consent)
          AND EXISTS (SELECT 1 FROM reviewer_user WHERE account_status = 'active')
          AND EXISTS (SELECT 1 FROM reviewer_access)
          AND d.user_id IS DISTINCT FROM ${reviewerUserId}::uuid
          AND (SELECT count(*) FROM submitted_review) = 1
          AND (
            ${mode}::text = 'approve'
            OR (
              ${mode}::text = 'reject'
              AND ${sanitizedReason}::text IS NOT NULL
              AND char_length(${sanitizedReason}::text) BETWEEN 1 AND 300
            )
          )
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
          'awaiting_review',
          CASE WHEN ${mode}::text = 'approve' THEN 'authorized' ELSE 'cancelled' END,
          updated.correlation_id,
          CASE
            WHEN ${mode}::text = 'approve' THEN jsonb_build_object(
              'review', 'approved',
              'reviewerUserId', ${reviewerUserId}::text,
              'planHash', d.authorization_plan_hash,
              'proposalVersion', d.proposal_version,
              'approvedProposalHash', d.approval_hash
            )
            ELSE jsonb_build_object(
              'review', 'rejected',
              'reviewerUserId', ${reviewerUserId}::text,
              'planHash', d.authorization_plan_hash,
              'proposalVersion', d.proposal_version
            )
          END
        FROM updated_job AS updated
        JOIN decision AS d ON d.id = updated.id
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
          ${reviewerUserId}::text,
          NULL::text,
          CASE WHEN ${mode}::text = 'approve' THEN 'approved' ELSE 'rejected' END,
          CASE
            WHEN ${mode}::text = 'approve' THEN 'human_review_approved'
            ELSE ${sanitizedReason}::text
          END,
          CASE
            WHEN ${mode}::text = 'approve' THEN jsonb_build_object(
              'planHash', d.authorization_plan_hash,
              'proposalVersion', d.proposal_version,
              'approvedProposalHash', d.approval_hash,
              'correlationId', updated.correlation_id
            )
            ELSE jsonb_build_object(
              'planHash', d.authorization_plan_hash,
              'proposalVersion', d.proposal_version,
              'correlationId', updated.correlation_id
            )
          END
        FROM updated_job AS updated
        JOIN decision AS d ON d.id = updated.id
        RETURNING id
      )
      SELECT
        (SELECT count(*)::int FROM target_job) AS job_count,
        (SELECT count(*)::int FROM owner_access) AS owner_count,
        (SELECT count(*)::int FROM active_consent) AS consent_count,
        (SELECT count(*)::int FROM reviewer_user) AS reviewer_count,
        (SELECT account_status FROM reviewer_user) AS reviewer_status,
        COALESCE((SELECT user_id FROM target_job) = ${reviewerUserId}::uuid, false) AS reviewer_is_owner,
        (SELECT count(*)::int FROM reviewer_access) AS reviewer_rel_count,
        (SELECT count(*)::int FROM submitted_review) AS submitted_count,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_operating_event) AS operating_event_count,
        (SELECT count(*)::int FROM inserted_review) AS review_count,
        (SELECT plan_valid FROM decision) AS plan_valid,
        (SELECT expected_agrees FROM decision) AS expected_agrees,
        (SELECT review_required FROM decision) AS review_required,
        (SELECT state FROM target_job) AS prior_state,
        (SELECT review_state FROM target_job) AS prior_review_state,
        (SELECT proposal_version FROM target_job) AS proposal_version,
        (SELECT authorization_plan_hash FROM target_job) AS authorization_plan_hash,
        (SELECT approval_hash FROM decision) AS approval_hash,
        (SELECT approved_proposal_hash FROM target_job) AS stored_approval_hash,
        (SELECT error_message FROM target_job) AS stored_error_message,
        (
          SELECT count(*)::int FROM review_events
          WHERE entity_type = 'operating_job'
            AND entity_id = (SELECT id FROM target_job)
            AND event_type = 'approved'
        ) AS approved_count,
        (
          SELECT reviewer_id FROM review_events
          WHERE entity_type = 'operating_job'
            AND entity_id = (SELECT id FROM target_job)
            AND event_type = 'approved'
          ORDER BY created_at
          LIMIT 1
        ) AS approved_reviewer,
        (
          SELECT count(*)::int FROM review_events
          WHERE entity_type = 'operating_job'
            AND entity_id = (SELECT id FROM target_job)
            AND event_type = 'rejected'
        ) AS rejected_count,
        (
          SELECT reviewer_id FROM review_events
          WHERE entity_type = 'operating_job'
            AND entity_id = (SELECT id FROM target_job)
            AND event_type = 'rejected'
          ORDER BY created_at
          LIMIT 1
        ) AS rejected_reviewer,
        (
          SELECT reason FROM review_events
          WHERE entity_type = 'operating_job'
            AND entity_id = (SELECT id FROM target_job)
            AND event_type = 'rejected'
          ORDER BY created_at
          LIMIT 1
        ) AS rejected_reason
    `);
    gate = readGate(result);
  } catch (error) {
    if (error instanceof OperatingReviewError) throw error;
    throw new OperatingReviewError("Operating review was not recorded", "decision_failed");
  }

  // SELECT FOR UPDATE returns the committed job row after a lock wait, while
  // review_events reads stay on the statement snapshot. A follow-up read sees
  // the decision row the winner already committed. This read does not write.
  if (
    gate.updatedCount === 0 &&
    ((gate.priorState === "authorized" && gate.priorReviewState === "approved") ||
      (gate.priorState === "cancelled" && gate.priorReviewState === "rejected"))
  ) {
    const audits = await db
      .select({
        eventType: reviewEvents.eventType,
        reviewerId: reviewEvents.reviewerId,
        reason: reviewEvents.reason,
      })
      .from(reviewEvents)
      .where(
        and(
          eq(reviewEvents.entityType, "operating_job"),
          eq(reviewEvents.entityId, jobId),
          inArray(reviewEvents.eventType, ["approved", "rejected"]),
        ),
      );
    const approved = audits.filter((row) => row.eventType === "approved");
    const rejected = audits.filter((row) => row.eventType === "rejected");
    gate.approvedCount = approved.length;
    gate.approvedReviewer = approved[0]?.reviewerId ?? null;
    gate.rejectedCount = rejected.length;
    gate.rejectedReviewer = rejected[0]?.reviewerId ?? null;
    gate.rejectedReason = rejected[0]?.reason ?? null;
  }

  const outcome = classify(gate, mode, reviewerUserId, sanitizedReason);
  if (outcome !== "updated" && outcome !== "replay") {
    throw new OperatingReviewError("Operating review was not recorded", "decision_failed");
  }
  const job = await loadJob(db, jobId, athleteId);
  if (!job) {
    throw new OperatingReviewError("Operating review was not recorded", "decision_failed");
  }
  if (mode === "approve" && job.authorizationPlanHash && job.proposalVersion > 0) {
    const expected = operatingReviewApprovalHash({
      planHash: job.authorizationPlanHash,
      proposalVersion: job.proposalVersion,
    });
    if (job.approvedProposalHash !== expected) {
      throw new OperatingReviewError("Operating review was not recorded", "decision_failed");
    }
  }
  return job;
}

export async function approveOperatingJob(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    reviewerUserId: string;
    expectedPlanHash: string;
    expectedProposalVersion: number;
  },
  options: ReviewDecisionOptions = {},
): Promise<OperatingJobRow> {
  return decide(db, input, "approve", options);
}

export async function rejectOperatingJob(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    reviewerUserId: string;
    expectedPlanHash: string;
    expectedProposalVersion: number;
    reason: string;
  },
  options: ReviewDecisionOptions = {},
): Promise<OperatingJobRow> {
  return decide(db, input, "reject", options);
}
