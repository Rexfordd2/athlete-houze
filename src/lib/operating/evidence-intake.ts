import { sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { SOURCE_ENVIRONMENTS } from "@/lib/intelligence-spine/contract";
import { operatingJobsEnabled } from "./policy";
import {
  operatingExecutionIdempotencyKey,
  operatingRecomputedPlanHashSql,
  operatingSourceEnvironment,
  operatingToolResultIntegrityHash,
  validateOperatingToolResult,
  type ValidatedExternalToolResult,
} from "./tool-dispatch";
import type { OperatingSourceEnvironment } from "./types";

/**
 * Durable intake of a completed external result after dispatch.
 * This is not an HTTP endpoint and does not authenticate the source.
 * A future connector must authenticate the source before calling it.
 *
 * Consent was required before dispatch. A revocation while the request
 * was in flight does not erase the factual result. This function does
 * not check current consent and does not apply the result.
 * Phase 2K-B must require current consent, an existing linked identity,
 * and Intelligence Spine verification before any Graph or Intelligence
 * side effect.
 *
 * Identity mapping is not created or changed here.
 * The only receipt state written here is held.
 * An exact replay of the same result returns the stored receipt status.
 * A later source attestation does not make that replay a conflict.
 *
 * sourceEnvironment is the trusted value stored from adapter
 * configuration. The tool payload cannot choose it.
 * Neon HTTP commits one statement. The receipt and execution reference
 * are written together, with no transaction callback.
 */
export class OperatingEvidenceError extends Error {
  readonly code: "disabled" | "evidence_rejected" | "evidence_conflict" | "evidence_failed";

  constructor(message: string, code: OperatingEvidenceError["code"]) {
    super(message);
    this.name = "OperatingEvidenceError";
    this.code = code;
  }
}

export type EvidenceIntakeOptions = {
  env?: Record<string, string | undefined>;
};

export type OperatingEvidenceRecord = {
  jobId: string;
  athleteId: string;
  receiptId: string;
  integrityHash: string;
  verificationStatus: "held" | "source_attested";
  sourceSystem: string;
  sourceEnvironment: OperatingSourceEnvironment;
  executionIdempotencyKey: string;
  replayed: boolean;
};

type StoredExecution = {
  jobId: string;
  athleteId: string;
  taskType: string;
  consentId: string;
  planHash: string;
  proposalVersion: number;
  sourceSystem: string;
  sourceEnvironment: OperatingSourceEnvironment;
  executionIdempotencyKey: string;
};

function assertEnabled(options: EvidenceIntakeOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingEvidenceError("Operating jobs are disabled", "disabled");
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

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function rethrowEvidenceFailure(error: unknown): never {
  if (error instanceof OperatingEvidenceError) throw error;
  throw new OperatingEvidenceError("Evidence result was not recorded", "evidence_failed");
}

function environmentList() {
  return sql.join(
    SOURCE_ENVIRONMENTS.map((environment) => sql`${environment}`),
    sql`, `,
  );
}

function readStoredExecution(
  row: Record<string, unknown> | undefined,
  jobId: string,
  athleteId: string,
): StoredExecution | null {
  if (!row || row.state !== "waiting_external") return null;
  const execution = asObject(row.execution);
  if (!execution || execution.status !== "waiting_external") return null;
  const sourceEnvironment = operatingSourceEnvironment(execution.sourceEnvironment);
  const sourceSystem = asText(execution.sourceSystem);
  const executionIdempotencyKey = asText(execution.idempotencyKey);
  const planHash = asText(row.plan_hash);
  const storedPlanHash = asText(row.stored_plan_hash);
  const recomputedHash = asText(row.recomputed_hash);
  const executionPlanHash = asText(execution.planHash);
  const proposalVersion = asInt(row.proposal_version);
  const executionProposalVersion = asInt(execution.proposalVersion);
  const taskType = asText(row.task_type);
  const consentId = asText(row.consent_id);
  if (
    !sourceEnvironment ||
    !sourceSystem ||
    !executionIdempotencyKey ||
    !planHash ||
    !storedPlanHash ||
    !recomputedHash ||
    !executionPlanHash ||
    proposalVersion == null ||
    proposalVersion < 1 ||
    executionProposalVersion !== proposalVersion ||
    !taskType ||
    !consentId ||
    recomputedHash !== planHash ||
    storedPlanHash !== planHash ||
    executionPlanHash !== planHash
  ) {
    return null;
  }
  const expectedKey = operatingExecutionIdempotencyKey({
    jobId,
    taskType,
    planHash,
    proposalVersion,
  });
  if (expectedKey !== executionIdempotencyKey) return null;
  return {
    jobId,
    athleteId,
    taskType,
    consentId,
    planHash,
    proposalVersion,
    sourceSystem,
    sourceEnvironment,
    executionIdempotencyKey,
  };
}

async function loadWaitingExecution(
  db: DbClient,
  jobId: string,
  athleteId: string,
): Promise<StoredExecution | null> {
  try {
    const result = await db.execute(sql`
      SELECT
        job.state,
        job.task_type,
        job.proposal_version,
        job.authorization_plan_hash AS plan_hash,
        job.consent_id,
        job.result_ref->>'planHash' AS stored_plan_hash,
        job.result_ref->'execution' AS execution,
        ${operatingRecomputedPlanHashSql("job")} AS recomputed_hash
      FROM operating_jobs AS job
      WHERE job.id = ${jobId}::uuid
        AND job.athlete_id = ${athleteId}::uuid
      FOR UPDATE
    `);
    return readStoredExecution(statementRows(result)[0], jobId, athleteId);
  } catch (error) {
    rethrowEvidenceFailure(error);
  }
}

export async function recordOperatingEvidenceResult(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    result: unknown;
  },
  options: EvidenceIntakeOptions = {},
): Promise<OperatingEvidenceRecord> {
  assertEnabled(options);
  const stored = await loadWaitingExecution(db, input.jobId, input.athleteId);
  if (!stored) {
    throw new OperatingEvidenceError("Evidence result is not acceptable", "evidence_rejected");
  }
  const validated = validateOperatingToolResult(input.result, {
    executionIdempotencyKey: stored.executionIdempotencyKey,
    sourceSystem: stored.sourceSystem,
  });
  if (!validated || validated.status !== "completed") {
    throw new OperatingEvidenceError("Evidence result is not acceptable", "evidence_rejected");
  }
  return persistHeldResult(db, stored, validated);
}

async function persistHeldResult(
  db: DbClient,
  stored: StoredExecution,
  result: ValidatedExternalToolResult,
): Promise<OperatingEvidenceRecord> {
  const integrityHash = operatingToolResultIntegrityHash(result);
  const ingest = JSON.stringify(result);
  const environments = environmentList();
  try {
    const recorded = await db.execute(sql`
      WITH target_job AS (
        SELECT
          job.id,
          job.athlete_id,
          job.task_type,
          job.consent_id,
          job.state,
          job.proposal_version,
          job.authorization_plan_hash,
          job.result_ref,
          ${operatingRecomputedPlanHashSql("job")} AS recomputed_hash
        FROM operating_jobs AS job
        WHERE job.id = ${stored.jobId}::uuid
          AND job.athlete_id = ${stored.athleteId}::uuid
        FOR UPDATE
      ),
      eligible AS (
        SELECT target.id, target.athlete_id, target.task_type, target.consent_id, target.result_ref
        FROM target_job AS target
        WHERE target.state = 'waiting_external'
          AND target.result_ref->'execution'->>'status' = 'waiting_external'
          AND target.result_ref->'execution'->>'idempotencyKey' = ${stored.executionIdempotencyKey}::text
          AND target.result_ref->'execution'->>'sourceSystem' = ${stored.sourceSystem}::text
          AND target.result_ref->'execution'->>'sourceEnvironment' = ${stored.sourceEnvironment}::text
          AND target.result_ref->'execution'->>'sourceEnvironment' IN (${environments})
          AND target.authorization_plan_hash = ${stored.planHash}::text
          AND target.result_ref->>'planHash' = target.authorization_plan_hash
          AND target.result_ref->'execution'->>'planHash' = target.authorization_plan_hash
          AND target.recomputed_hash = target.authorization_plan_hash
          AND target.proposal_version = ${stored.proposalVersion}::int
          AND target.result_ref->'execution'->>'proposalVersion' = target.proposal_version::text
          AND target.task_type = ${stored.taskType}::text
          AND target.consent_id = ${stored.consentId}::uuid
      ),
      inserted_receipt AS (
        INSERT INTO evidence_receipts (
          job_id,
          athlete_id,
          source_system,
          task_type,
          status,
          occurred_at,
          received_at,
          subject,
          payload_reference,
          ingest_ref,
          integrity_hash,
          consent_id,
          verification_status,
          app_report_id,
          idempotency_key
        )
        SELECT
          eligible.id,
          eligible.athlete_id,
          ${stored.sourceSystem}::text,
          eligible.task_type,
          'completed',
          ${result.occurredAt}::timestamptz,
          now(),
          ${result.subject}::text,
          ${result.eventId}::text,
          ${ingest}::jsonb,
          ${integrityHash}::text,
          eligible.consent_id,
          'held',
          NULL,
          ${stored.executionIdempotencyKey}::text
        FROM eligible
        ON CONFLICT (source_system, idempotency_key) DO NOTHING
        RETURNING id
      ),
      preexisting_receipt AS (
        SELECT
          receipts.id,
          receipts.integrity_hash,
          receipts.job_id,
          receipts.athlete_id,
          receipts.verification_status
        FROM evidence_receipts AS receipts
        WHERE receipts.source_system = ${stored.sourceSystem}::text
          AND receipts.idempotency_key = ${stored.executionIdempotencyKey}::text
      ),
      decision AS (
        SELECT
          CASE
            WHEN (SELECT count(*) FROM eligible) <> 1 THEN 'evidence_rejected'
            WHEN (SELECT count(*) FROM inserted_receipt) = 1 THEN 'record'
            WHEN (SELECT count(*) FROM preexisting_receipt) <> 1 THEN 'evidence_failed'
            WHEN (SELECT integrity_hash FROM preexisting_receipt) IS DISTINCT FROM ${integrityHash}::text
              OR (SELECT job_id FROM preexisting_receipt) IS DISTINCT FROM (SELECT id FROM eligible)
              OR (SELECT athlete_id FROM preexisting_receipt) IS DISTINCT FROM (SELECT athlete_id FROM eligible)
              OR (SELECT verification_status FROM preexisting_receipt) NOT IN ('held', 'source_attested')
            THEN 'evidence_conflict'
            ELSE 'replay'
          END AS action,
          COALESCE(
            (SELECT id FROM inserted_receipt),
            (SELECT id FROM preexisting_receipt)
          ) AS receipt_id
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          result_ref = jsonb_set(
            jobs.result_ref,
            '{execution}',
            jsonb_strip_nulls(jsonb_build_object(
              'version', 1,
              'status', 'waiting_external',
              'toolStatus', 'completed',
              'idempotencyKey', eligible.result_ref->'execution'->>'idempotencyKey',
              'sourceSystem', eligible.result_ref->'execution'->>'sourceSystem',
              'sourceEnvironment', eligible.result_ref->'execution'->>'sourceEnvironment',
              'eventType', ${result.eventType}::text,
              'eventId', ${result.eventId}::text,
              'occurredAt', ${result.occurredAt}::text,
              'attemptStarted', eligible.result_ref->'execution'->'attemptStarted',
              'workerId', eligible.result_ref->'execution'->>'workerId',
              'planHash', eligible.result_ref->'execution'->>'planHash',
              'proposalVersion', eligible.result_ref->'execution'->'proposalVersion',
              'integrityHash', ${integrityHash}::text
            )),
            true
          ),
          updated_at = now()
        FROM eligible, decision
        WHERE jobs.id = eligible.id
          AND decision.action = 'record'
        RETURNING jobs.id
      )
      SELECT
        decision.action,
        decision.receipt_id,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT result_ref->'execution'->>'sourceEnvironment' FROM eligible) AS source_environment,
        CASE
          WHEN (SELECT count(*) FROM inserted_receipt) = 1 THEN 'held'
          ELSE (SELECT verification_status FROM preexisting_receipt)
        END AS verification_status
      FROM decision
    `);
    const row = statementRows(recorded)[0];
    const action = asText(row?.action);
    if (action === "evidence_conflict") {
      throw new OperatingEvidenceError("Evidence result conflicts with stored evidence", "evidence_conflict");
    }
    if (action === "evidence_rejected") {
      throw new OperatingEvidenceError("Evidence result is not acceptable", "evidence_rejected");
    }
    const receiptId = asText(row?.receipt_id);
    const sourceEnvironment = operatingSourceEnvironment(row?.source_environment);
    const verificationStatus = row?.verification_status;
    if (
      (action !== "record" && action !== "replay") ||
      !receiptId ||
      sourceEnvironment !== stored.sourceEnvironment ||
      (verificationStatus !== "held" && verificationStatus !== "source_attested") ||
      (action === "record" && (asInt(row?.updated_count) !== 1 || verificationStatus !== "held"))
    ) {
      throw new OperatingEvidenceError("Evidence result was not recorded", "evidence_failed");
    }
    return {
      jobId: stored.jobId,
      athleteId: stored.athleteId,
      receiptId,
      integrityHash,
      verificationStatus,
      sourceSystem: stored.sourceSystem,
      sourceEnvironment,
      executionIdempotencyKey: stored.executionIdempotencyKey,
      replayed: action === "replay",
    };
  } catch (error) {
    rethrowEvidenceFailure(error);
  }
}
