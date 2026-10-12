import { sql, type SQL } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  INTELLIGENCE_SPINE_SCHEMA_VERSION,
  SOURCE_APPS,
  SOURCE_ENVIRONMENTS,
  validateAppReport,
} from "@/lib/intelligence-spine/contract";
import { isInternalSafeTaskType, operatingJobsEnabled } from "./policy";
import { operatingReviewApprovalHash } from "./review-decision";
import {
  operatingExecutionIdempotencyKey,
  operatingRecomputedPlanHashSql,
  operatingSourceEnvironment,
  operatingToolResultIntegrityHash,
  validateOperatingToolResult,
  type ValidatedExternalToolResult,
} from "./tool-dispatch";
import { INTERNAL_SAFE_TASK_TYPES, type OperatingSourceEnvironment } from "./types";

/**
 * Promote one held receipt to source attestation.
 * This is not an HTTP endpoint and does not authenticate a callback.
 * A future connector must authenticate the caller before invoking it.
 *
 * source attestation means the stored result matches the authorized
 * execution, the current owner and consent, an existing linked identity,
 * and the Intelligence Spine contract. It is not an operator review.
 *
 * The job stays waiting_external. No report, signal, graph, or delivery
 * row is written. Identity rows are read and never changed.
 * Neon HTTP commits one statement. The status change and audit event
 * are the same statement, with no transaction callback.
 */
export class OperatingEvidenceVerificationError extends Error {
  readonly code: "disabled" | "evidence_rejected" | "evidence_failed";

  constructor(message: string, code: OperatingEvidenceVerificationError["code"]) {
    super(message);
    this.name = "OperatingEvidenceVerificationError";
    this.code = code;
  }
}

export type EvidenceVerificationOptions = {
  env?: Record<string, string | undefined>;
};

export type OperatingEvidenceAttestation = {
  jobId: string;
  athleteId: string;
  receiptId: string;
  integrityHash: string;
  verificationStatus: "held" | "source_attested";
  sourceSystem: string;
  sourceEnvironment: string;
  replayed: boolean;
};

const RESULT_KEYS = [
  "eventId",
  "eventType",
  "externalAthleteId",
  "idempotencyKey",
  "occurredAt",
  "payload",
  "sourceSystem",
  "status",
  "subject",
  "units",
];

type LoadedReceipt = {
  jobId: string;
  athleteId: string;
  userId: string;
  correlationId: string;
  state: string;
  taskType: string;
  consentId: string;
  proposalVersion: number;
  authorizationPolicy: string;
  reviewState: string;
  approvedProposalHash: string | null;
  planHash: string;
  storedPlanHash: string;
  recomputedHash: string;
  executionStatus: string;
  toolStatus: string;
  executionSourceSystem: string;
  executionSourceEnvironment: string;
  executionIdempotencyKey: string;
  executionPlanHash: string;
  executionProposalVersion: number;
  executionIntegrityHash: string;
  executionEventId: string;
  executionEventType: string;
  executionOccurredAt: string;
  receiptId: string;
  receiptSourceSystem: string;
  receiptStatus: string;
  ingest: unknown;
  integrityHash: string;
  receiptConsentId: string;
  verificationStatus: string;
  receiptIdempotencyKey: string;
  receiptAthleteId: string;
  receiptJobId: string;
  receivedAt: string;
  appReportId: string | null;
  ownerActive: boolean;
  consentActive: boolean;
};

function assertEnabled(options: EvidenceVerificationOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingEvidenceVerificationError("Operating jobs are disabled", "disabled");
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

function asInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) return Number(value);
  return null;
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true";
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function asIso(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  return null;
}

function rethrowVerificationFailure(error: unknown): never {
  if (error instanceof OperatingEvidenceVerificationError) throw error;
  throw new OperatingEvidenceVerificationError("Held evidence was not attested", "evidence_failed");
}

function rejectEvidence(): never {
  throw new OperatingEvidenceVerificationError("Evidence result is not acceptable", "evidence_rejected");
}

function textList(values: readonly string[]): SQL {
  return sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );
}

function ingestIsExact(value: unknown): boolean {
  const record = asObject(value);
  if (!record) return false;
  const keys = Object.keys(record).sort();
  return keys.length === RESULT_KEYS.length && keys.every((key, index) => key === RESULT_KEYS[index]);
}

function authorizationIntact(row: LoadedReceipt): boolean {
  const internalSafe =
    isInternalSafeTaskType(row.taskType) && row.authorizationPolicy === "internal_safe";
  if (internalSafe) {
    return row.reviewState === "not_required" && row.approvedProposalHash == null;
  }
  if (row.reviewState !== "approved" || !row.approvedProposalHash) return false;
  return (
    row.approvedProposalHash ===
    operatingReviewApprovalHash({
      planHash: row.planHash,
      proposalVersion: row.proposalVersion,
    })
  );
}

function planIntact(row: LoadedReceipt): boolean {
  const expectedKey = operatingExecutionIdempotencyKey({
    jobId: row.jobId,
    taskType: row.taskType,
    planHash: row.planHash,
    proposalVersion: row.proposalVersion,
  });
  return (
    row.state === "waiting_external" &&
    row.executionStatus === "waiting_external" &&
    row.toolStatus === "completed" &&
    row.recomputedHash === row.planHash &&
    row.storedPlanHash === row.planHash &&
    row.executionPlanHash === row.planHash &&
    row.proposalVersion >= 1 &&
    row.executionProposalVersion === row.proposalVersion &&
    expectedKey === row.executionIdempotencyKey &&
    expectedKey === row.receiptIdempotencyKey
  );
}

function readLoaded(row: Record<string, unknown> | undefined): LoadedReceipt | null {
  if (!row) return null;
  const execution = asObject(row.execution);
  if (!execution) return null;
  const proposalVersion = asInt(row.proposal_version);
  const executionProposalVersion = asInt(execution.proposalVersion);
  const planHash = asText(row.plan_hash);
  const storedPlanHash = asText(row.stored_plan_hash);
  const recomputedHash = asText(row.recomputed_hash);
  const receivedAt = asIso(row.received_at);
  const jobId = asText(row.job_id);
  const athleteId = asText(row.athlete_id);
  const userId = asText(row.user_id);
  const correlationId = asText(row.correlation_id);
  const state = asText(row.state);
  const taskType = asText(row.task_type);
  const consentId = asText(row.consent_id);
  const authorizationPolicy = asText(row.authorization_policy);
  const reviewState = asText(row.review_state);
  const receiptId = asText(row.receipt_id);
  const receiptSourceSystem = asText(row.receipt_source_system);
  const receiptStatus = asText(row.receipt_status);
  const integrityHash = asText(row.integrity_hash);
  const receiptConsentId = asText(row.receipt_consent_id);
  const verificationStatus = asText(row.verification_status);
  const receiptIdempotencyKey = asText(row.receipt_idempotency_key);
  const receiptAthleteId = asText(row.receipt_athlete_id);
  const receiptJobId = asText(row.receipt_job_id);
  const executionStatus = asText(execution.status);
  const toolStatus = asText(execution.toolStatus);
  const executionSourceSystem = asText(execution.sourceSystem);
  const executionSourceEnvironment = asText(execution.sourceEnvironment);
  const executionIdempotencyKey = asText(execution.idempotencyKey);
  const executionPlanHash = asText(execution.planHash);
  const executionIntegrityHash = asText(execution.integrityHash);
  const executionEventId = asText(execution.eventId);
  const executionEventType = asText(execution.eventType);
  const executionOccurredAt = asText(execution.occurredAt);
  if (
    proposalVersion == null ||
    executionProposalVersion == null ||
    !planHash ||
    !storedPlanHash ||
    !recomputedHash ||
    !receivedAt ||
    !jobId ||
    !athleteId ||
    !userId ||
    !correlationId ||
    !state ||
    !taskType ||
    !consentId ||
    !authorizationPolicy ||
    !reviewState ||
    !receiptId ||
    !receiptSourceSystem ||
    !receiptStatus ||
    !integrityHash ||
    !receiptConsentId ||
    !verificationStatus ||
    !receiptIdempotencyKey ||
    !receiptAthleteId ||
    !receiptJobId ||
    !executionStatus ||
    !toolStatus ||
    !executionSourceSystem ||
    !executionSourceEnvironment ||
    !executionIdempotencyKey ||
    !executionPlanHash ||
    !executionIntegrityHash ||
    !executionEventId ||
    !executionEventType ||
    !executionOccurredAt
  ) {
    return null;
  }
  return {
    jobId,
    athleteId,
    userId,
    correlationId,
    state,
    taskType,
    consentId,
    proposalVersion,
    authorizationPolicy,
    reviewState,
    approvedProposalHash: asText(row.approved_proposal_hash),
    planHash,
    storedPlanHash,
    recomputedHash,
    executionStatus,
    toolStatus,
    executionSourceSystem,
    executionSourceEnvironment,
    executionIdempotencyKey,
    executionPlanHash,
    executionProposalVersion,
    executionIntegrityHash,
    executionEventId,
    executionEventType,
    executionOccurredAt,
    receiptId,
    receiptSourceSystem,
    receiptStatus,
    ingest: asJson(row.ingest_ref),
    integrityHash,
    receiptConsentId,
    verificationStatus,
    receiptIdempotencyKey,
    receiptAthleteId,
    receiptJobId,
    receivedAt,
    appReportId: asText(row.app_report_id),
    ownerActive: asBool(row.owner_active),
    consentActive: asBool(row.consent_active),
  };
}

async function loadHeldReceipt(
  db: DbClient,
  jobId: string,
  athleteId: string,
): Promise<LoadedReceipt | null> {
  try {
    const result = await db.execute(sql`
      SELECT
        job.id AS job_id,
        job.athlete_id,
        job.user_id,
        job.correlation_id,
        job.state,
        job.task_type,
        job.consent_id,
        job.proposal_version,
        job.authorization_policy,
        job.review_state,
        job.approved_proposal_hash,
        job.authorization_plan_hash AS plan_hash,
        job.result_ref->>'planHash' AS stored_plan_hash,
        job.result_ref->'execution' AS execution,
        ${operatingRecomputedPlanHashSql("job")} AS recomputed_hash,
        receipts.id AS receipt_id,
        receipts.source_system AS receipt_source_system,
        receipts.status AS receipt_status,
        receipts.ingest_ref,
        receipts.integrity_hash,
        receipts.consent_id AS receipt_consent_id,
        receipts.verification_status,
        receipts.idempotency_key AS receipt_idempotency_key,
        receipts.athlete_id AS receipt_athlete_id,
        receipts.job_id AS receipt_job_id,
        receipts.received_at,
        receipts.app_report_id,
        EXISTS (
          SELECT 1
          FROM athlete_user_relationships AS owner_rel
          WHERE owner_rel.user_id = job.user_id
            AND owner_rel.athlete_id = job.athlete_id
            AND owner_rel.status = 'active'
        ) AS owner_active,
        EXISTS (
          SELECT 1
          FROM operating_consents AS active_consent
          WHERE active_consent.id = job.consent_id
            AND active_consent.user_id = job.user_id
            AND active_consent.athlete_id = job.athlete_id
            AND active_consent.status = 'active'
        ) AS consent_active
      FROM operating_jobs AS job
      JOIN evidence_receipts AS receipts
        ON receipts.job_id = job.id
       AND receipts.athlete_id = job.athlete_id
       AND receipts.idempotency_key = job.result_ref->'execution'->>'idempotencyKey'
       AND receipts.source_system = job.result_ref->'execution'->>'sourceSystem'
      WHERE job.id = ${jobId}::uuid
        AND job.athlete_id = ${athleteId}::uuid
    `);
    return readLoaded(statementRows(result)[0]);
  } catch (error) {
    rethrowVerificationFailure(error);
  }
}

function resultBound(row: LoadedReceipt, result: ValidatedExternalToolResult, hash: string): boolean {
  return (
    result.status === "completed" &&
    hash === row.integrityHash &&
    hash === row.executionIntegrityHash &&
    result.sourceSystem === row.receiptSourceSystem &&
    result.sourceSystem === row.executionSourceSystem &&
    result.idempotencyKey === row.receiptIdempotencyKey &&
    result.idempotencyKey === row.executionIdempotencyKey &&
    result.eventId === row.executionEventId &&
    result.eventType === row.executionEventType &&
    result.occurredAt === row.executionOccurredAt &&
    row.receiptJobId === row.jobId &&
    row.receiptAthleteId === row.athleteId &&
    row.receiptConsentId === row.consentId &&
    row.receiptStatus === "completed" &&
    ingestIsExact(row.ingest)
  );
}

/** Candidate report for the existing Spine validator. Invalid payloads are not rewritten. */
export function candidateOperatingAppReport(input: {
  result: ValidatedExternalToolResult;
  athleteId: string;
  reportedAt: string;
  correlationId: string;
  sourceEnvironment: OperatingSourceEnvironment;
}): Record<string, unknown> {
  return {
    schemaVersion: INTELLIGENCE_SPINE_SCHEMA_VERSION,
    eventId: input.result.eventId,
    eventType: input.result.eventType,
    sourceApp: input.result.sourceSystem,
    sourceEnvironment: input.sourceEnvironment,
    externalAthleteId: input.result.externalAthleteId,
    athleteId: input.athleteId,
    occurredAt: input.result.occurredAt,
    reportedAt: input.reportedAt,
    idempotencyKey: input.result.idempotencyKey,
    payload: input.result.payload,
    units: input.result.units ?? {},
    provenance: {
      sourceRecordId: input.result.eventId,
      correlationId: input.correlationId,
      verificationStatus: "source_attested",
      sourceReferences: [{ type: input.result.sourceSystem, id: input.result.eventId }],
    },
    consent: { sharingScope: "internal" },
  };
}

function heldResult(row: LoadedReceipt): OperatingEvidenceAttestation {
  return {
    jobId: row.jobId,
    athleteId: row.athleteId,
    receiptId: row.receiptId,
    integrityHash: row.integrityHash,
    verificationStatus: "held",
    sourceSystem: row.receiptSourceSystem,
    sourceEnvironment: row.executionSourceEnvironment,
    replayed: false,
  };
}

function attestedResult(row: LoadedReceipt, replayed: boolean): OperatingEvidenceAttestation {
  return {
    jobId: row.jobId,
    athleteId: row.athleteId,
    receiptId: row.receiptId,
    integrityHash: row.integrityHash,
    verificationStatus: "source_attested",
    sourceSystem: row.receiptSourceSystem,
    sourceEnvironment: row.executionSourceEnvironment,
    replayed,
  };
}

async function linkedIdentityCount(
  db: DbClient,
  row: LoadedReceipt,
  externalAthleteId: string,
): Promise<number> {
  try {
    const result = await db.execute(sql`
      SELECT count(*)::int AS linked_count
      FROM athlete_external_identities AS identity_row
      WHERE identity_row.source_app = ${row.executionSourceSystem}::text
        AND identity_row.external_athlete_id = ${externalAthleteId}::text
        AND identity_row.athlete_id = ${row.athleteId}::uuid
        AND identity_row.status = 'linked'
    `);
    return asInt(statementRows(result)[0]?.linked_count) ?? 0;
  } catch (error) {
    rethrowVerificationFailure(error);
  }
}

export function authorizationOkSql(): SQL {
  const types = textList(INTERNAL_SAFE_TASK_TYPES);
  return sql`(
    (
      job.task_type IN (${types})
      AND job.authorization_policy = 'internal_safe'
      AND job.review_state = 'not_required'
      AND job.approved_proposal_hash IS NULL
    )
    OR
    (
      NOT (
        job.task_type IN (${types})
        AND job.authorization_policy = 'internal_safe'
      )
      AND job.review_state = 'approved'
      AND job.approved_proposal_hash IS NOT NULL
      AND job.approved_proposal_hash = encode(sha256(convert_to(
        '{"planHash":' || to_json(job.authorization_plan_hash)::text
        || ',"proposalVersion":' || to_json(job.proposal_version)::text
        || '}',
        'UTF8'
      )), 'hex')
      AND (
        SELECT count(*)
        FROM review_events AS submitted_review
        WHERE submitted_review.entity_type = 'operating_job'
          AND submitted_review.entity_id = job.id
          AND submitted_review.athlete_id = job.athlete_id
          AND submitted_review.event_type = 'submitted'
          AND submitted_review.metadata->>'planHash' IS NOT DISTINCT FROM job.authorization_plan_hash
          AND submitted_review.metadata->>'proposalVersion' IS NOT DISTINCT FROM job.proposal_version::text
      ) = 1
      AND (
        SELECT count(*)
        FROM review_events AS approved_review
        WHERE approved_review.entity_type = 'operating_job'
          AND approved_review.entity_id = job.id
          AND approved_review.athlete_id = job.athlete_id
          AND approved_review.event_type = 'approved'
          AND approved_review.reviewer_id IS NOT NULL
          AND approved_review.metadata->>'planHash' IS NOT DISTINCT FROM job.authorization_plan_hash
          AND approved_review.metadata->>'proposalVersion' IS NOT DISTINCT FROM job.proposal_version::text
          AND approved_review.metadata->>'approvedProposalHash' IS NOT DISTINCT FROM job.approved_proposal_hash
      ) = 1
    )
  )`;
}

export function executionKeySql(): SQL {
  return sql`(
    'op_' || encode(sha256(convert_to(
      '{"version":1,"jobId":' || to_json(job.id::text)::text
      || ',"taskType":' || to_json(job.task_type)::text
      || ',"planHash":' || to_json(job.authorization_plan_hash)::text
      || ',"proposalVersion":' || to_json(job.proposal_version)::text
      || '}',
      'UTF8'
    )), 'hex')
  )`;
}

async function attestReceipt(
  db: DbClient,
  row: LoadedReceipt,
  result: ValidatedExternalToolResult,
  hash: string,
  sourceEnvironment: OperatingSourceEnvironment,
): Promise<OperatingEvidenceAttestation> {
  const ingest = JSON.stringify(result);
  const sources = textList(SOURCE_APPS);
  const environments = textList(SOURCE_ENVIRONMENTS);
  try {
    const recorded = await db.execute(sql`
      WITH locked AS (
        SELECT
          job.id AS job_id,
          job.athlete_id,
          job.correlation_id,
          job.state,
          job.proposal_version,
          job.authorization_plan_hash AS plan_hash,
          job.result_ref->>'planHash' AS stored_plan_hash,
          job.result_ref->'execution'->>'status' AS execution_status,
          job.result_ref->'execution'->>'toolStatus' AS tool_status,
          job.result_ref->'execution'->>'planHash' AS execution_plan_hash,
          job.result_ref->'execution'->>'proposalVersion' AS execution_proposal_version,
          job.result_ref->'execution'->>'integrityHash' AS execution_integrity_hash,
          job.result_ref->'execution'->>'idempotencyKey' AS execution_key,
          job.result_ref->'execution'->>'sourceSystem' AS execution_source,
          job.result_ref->'execution'->>'sourceEnvironment' AS execution_environment,
          ${operatingRecomputedPlanHashSql("job")} AS recomputed_hash,
          ${executionKeySql()} AS recomputed_key,
          ${authorizationOkSql()} AS authorization_ok,
          receipts.id AS receipt_id,
          receipts.verification_status,
          receipts.integrity_hash,
          receipts.source_system,
          receipts.status AS receipt_status,
          receipts.idempotency_key,
          receipts.consent_id AS receipt_consent_id,
          receipts.app_report_id,
          receipts.ingest_ref,
          EXISTS (
            SELECT 1
            FROM athlete_user_relationships AS owner_rel
            WHERE owner_rel.user_id = job.user_id
              AND owner_rel.athlete_id = job.athlete_id
              AND owner_rel.status = 'active'
          ) AS owner_ok,
          EXISTS (
            SELECT 1
            FROM operating_consents AS active_consent
            WHERE active_consent.id = job.consent_id
              AND active_consent.user_id = job.user_id
              AND active_consent.athlete_id = job.athlete_id
              AND active_consent.status = 'active'
          ) AS consent_ok,
          (
            SELECT count(*)
            FROM athlete_external_identities AS identity_row
            WHERE identity_row.source_app = ${row.executionSourceSystem}::text
              AND identity_row.external_athlete_id = ${result.externalAthleteId}::text
              AND identity_row.athlete_id = job.athlete_id
              AND identity_row.status = 'linked'
          ) = 1 AS identity_ok
        FROM operating_jobs AS job
        JOIN evidence_receipts AS receipts
          ON receipts.id = ${row.receiptId}::uuid
         AND receipts.job_id = job.id
         AND receipts.athlete_id = job.athlete_id
        WHERE job.id = ${row.jobId}::uuid
          AND job.athlete_id = ${row.athleteId}::uuid
        FOR UPDATE OF job, receipts
      ),
      eligible AS (
        SELECT locked.job_id, locked.athlete_id, locked.correlation_id, locked.receipt_id,
          locked.source_system, locked.integrity_hash
        FROM locked
        WHERE locked.state = 'waiting_external'
          AND locked.execution_status = 'waiting_external'
          AND locked.tool_status = 'completed'
          AND locked.verification_status = 'held'
          AND locked.recomputed_hash = locked.plan_hash
          AND locked.stored_plan_hash = locked.plan_hash
          AND locked.execution_plan_hash = locked.plan_hash
          AND locked.execution_proposal_version = locked.proposal_version::text
          AND locked.proposal_version = ${row.proposalVersion}::int
          AND locked.recomputed_key = locked.execution_key
          AND locked.execution_key = locked.idempotency_key
          AND locked.execution_key = ${row.executionIdempotencyKey}::text
          AND locked.execution_integrity_hash = locked.integrity_hash
          AND locked.integrity_hash = ${hash}::text
          AND locked.execution_source = locked.source_system
          AND locked.execution_source = ${row.executionSourceSystem}::text
          AND locked.execution_source IN (${sources})
          AND locked.execution_environment = ${sourceEnvironment}::text
          AND locked.execution_environment IN (${environments})
          AND locked.receipt_status = 'completed'
          AND locked.receipt_consent_id = ${row.consentId}::uuid
          AND locked.app_report_id IS NULL
          AND locked.ingest_ref = ${ingest}::jsonb
          AND locked.authorization_ok
          AND locked.owner_ok
          AND locked.consent_ok
          AND locked.identity_ok
      ),
      updated_receipt AS (
        UPDATE evidence_receipts AS receipts
        SET verification_status = 'source_attested'
        FROM eligible
        WHERE receipts.id = eligible.receipt_id
          AND receipts.verification_status = 'held'
        RETURNING receipts.id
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
          eligible.job_id,
          eligible.athlete_id,
          'waiting_external',
          'waiting_external',
          eligible.correlation_id,
          jsonb_build_object(
            'event', 'evidence_source_attested'::text,
            'receiptId', updated.id::text,
            'sourceSystem', eligible.source_system,
            'integrityHash', eligible.integrity_hash
          )
        FROM updated_receipt AS updated
        JOIN eligible ON eligible.receipt_id = updated.id
        RETURNING id
      )
      SELECT
        CASE
          WHEN (SELECT count(*) FROM updated_receipt) = 1
            AND (SELECT count(*) FROM inserted_event) = 1 THEN 'attest'
          WHEN (SELECT count(*) FROM updated_receipt) = 0
            AND (SELECT count(*) FROM inserted_event) = 0
            AND (SELECT verification_status FROM locked) = 'source_attested'
            AND (SELECT integrity_hash FROM locked) = ${hash}::text THEN 'replay'
          WHEN (SELECT count(*) FROM updated_receipt) = 0
            AND (SELECT count(*) FROM inserted_event) = 0 THEN 'remain_held'
          ELSE 'mismatch'
        END AS action,
        (SELECT count(*)::int FROM updated_receipt) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count,
        (SELECT receipt_id FROM locked) AS receipt_id
    `);
    const recordedRow = statementRows(recorded)[0];
    const action = asText(recordedRow?.action);
    const receiptId = asText(recordedRow?.receipt_id);
    if (action === "attest") {
      if (asInt(recordedRow?.updated_count) !== 1 || asInt(recordedRow?.event_count) !== 1 || receiptId !== row.receiptId) {
        throw new OperatingEvidenceVerificationError("Held evidence was not attested", "evidence_failed");
      }
      return attestedResult(row, false);
    }
    if (action === "replay" && receiptId === row.receiptId) return attestedResult(row, true);
    if (action === "remain_held" && receiptId === row.receiptId) return heldResult(row);
    throw new OperatingEvidenceVerificationError("Held evidence was not attested", "evidence_failed");
  } catch (error) {
    rethrowVerificationFailure(error);
  }
}

export async function attestHeldOperatingEvidence(
  db: DbClient,
  input: { jobId: string; athleteId: string },
  options: EvidenceVerificationOptions = {},
): Promise<OperatingEvidenceAttestation> {
  assertEnabled(options);
  const row = await loadHeldReceipt(db, input.jobId, input.athleteId);
  if (!row) rejectEvidence();
  const validated = validateOperatingToolResult(row.ingest, {
    executionIdempotencyKey: row.executionIdempotencyKey,
    sourceSystem: row.executionSourceSystem,
  });
  const hash = validated ? operatingToolResultIntegrityHash(validated) : null;
  if (!validated || !hash || !resultBound(row, validated, hash)) rejectEvidence();
  if (row.verificationStatus === "source_attested") return attestedResult(row, true);
  if (row.verificationStatus !== "held") rejectEvidence();
  if (!planIntact(row) || !authorizationIntact(row)) rejectEvidence();
  const sourceEnvironment = operatingSourceEnvironment(row.executionSourceEnvironment);
  const sourceTrusted = (SOURCE_APPS as readonly string[]).includes(row.executionSourceSystem);
  if (!sourceTrusted || !sourceEnvironment || !row.ownerActive || !row.consentActive) {
    return heldResult(row);
  }
  const linked = await linkedIdentityCount(db, row, validated.externalAthleteId);
  if (linked !== 1) return heldResult(row);
  const candidate = candidateOperatingAppReport({
    result: validated,
    athleteId: row.athleteId,
    reportedAt: row.receivedAt,
    correlationId: row.correlationId,
    sourceEnvironment,
  });
  if (!validateAppReport(candidate).ok) return heldResult(row);
  return attestReceipt(db, row, validated, hash, sourceEnvironment);
}
