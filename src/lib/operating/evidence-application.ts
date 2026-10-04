import { and, eq, or, sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { appReports } from "@/db/schema";
import {
  insertGuardedLinkedAppReport,
  prepareLinkedIntelligenceReport,
  type PreparedLinkedIntelligenceReport,
} from "@/lib/intelligence-spine/ingest";
import {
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
import type { OperatingSourceEnvironment } from "./types";
import { candidateOperatingAppReport } from "./evidence-verification";

/**
 * Apply one source-attested operating receipt to the Intelligence Spine.
 * This is not an HTTP endpoint. The job stays waiting_external.
 * The receipt stays source_attested. This does not mark operator review,
 * complete the job, attach evidence ids, or write a delivery.
 *
 * The report insert is one guarded statement. Binding the receipt id and
 * the audit event is a later statement so a crash between them can be
 * retried without creating a second report.
 */
export class OperatingEvidenceApplicationError extends Error {
  readonly code: "disabled" | "evidence_rejected" | "evidence_conflict" | "evidence_failed";

  constructor(message: string, code: OperatingEvidenceApplicationError["code"]) {
    super(message);
    this.name = "OperatingEvidenceApplicationError";
    this.code = code;
  }
}

export type EvidenceApplicationOptions = {
  env?: Record<string, string | undefined>;
};

export type OperatingEvidenceApplication = {
  jobId: string;
  athleteId: string;
  receiptId: string;
  appReportId: string | null;
  verificationStatus: "source_attested";
  applied: boolean;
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
};

function assertEnabled(options: EvidenceApplicationOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingEvidenceApplicationError("Operating jobs are disabled", "disabled");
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

function rejectEvidence(): never {
  throw new OperatingEvidenceApplicationError("Evidence result is not acceptable", "evidence_rejected");
}

function conflictEvidence(): never {
  throw new OperatingEvidenceApplicationError(
    "Evidence result conflicts with stored evidence",
    "evidence_conflict",
  );
}

function rethrowApplicationFailure(error: unknown): never {
  if (error instanceof OperatingEvidenceApplicationError) throw error;
  throw new OperatingEvidenceApplicationError("Source-attested evidence was not applied", "evidence_failed");
}

function ingestIsExact(value: unknown): boolean {
  const record = asObject(value);
  if (!record) return false;
  const keys = Object.keys(record).sort();
  return keys.length === RESULT_KEYS.length && keys.every((key, index) => key === RESULT_KEYS[index]);
}

function stableJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(",")}]`;
  if (!value || typeof value !== "object") return JSON.stringify(value);
  const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  return `{${entries.map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`).join(",")}}`;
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
    ingestIsExact(row.ingest) &&
    (SOURCE_APPS as readonly string[]).includes(row.executionSourceSystem) &&
    operatingSourceEnvironment(row.executionSourceEnvironment) !== null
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
  };
}

async function loadReceipt(db: DbClient, jobId: string, athleteId: string): Promise<LoadedReceipt | null> {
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
        receipts.app_report_id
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
    rethrowApplicationFailure(error);
  }
}

function reportMatches(
  row: typeof appReports.$inferSelect,
  expected: PreparedLinkedIntelligenceReport,
): boolean {
  return (
    row.schemaVersion === expected.schemaVersion &&
    row.eventId === expected.eventId &&
    row.eventType === expected.eventType &&
    row.sourceApp === expected.sourceApp &&
    row.sourceEnvironment === expected.sourceEnvironment &&
    row.externalAthleteId === expected.externalAthleteId &&
    row.athleteId === expected.athleteId &&
    row.identityStatus === expected.identityStatus &&
    row.processingStatus === expected.processingStatus &&
    asIso(row.occurredAt) === expected.occurredAt &&
    asIso(row.reportedAt) === expected.reportedAt &&
    row.idempotencyKey === expected.idempotencyKey &&
    stableJson(row.payload) === stableJson(expected.payload) &&
    stableJson(row.units) === stableJson(expected.units) &&
    stableJson(row.provenance) === stableJson(expected.provenance) &&
    stableJson(row.consent) === stableJson(expected.consent)
  );
}

async function loadCandidateReports(db: DbClient, expected: PreparedLinkedIntelligenceReport) {
  return db
    .select()
    .from(appReports)
    .where(
      and(
        eq(appReports.sourceApp, expected.sourceApp),
        or(eq(appReports.idempotencyKey, expected.idempotencyKey), eq(appReports.eventId, expected.eventId)),
      ),
    );
}

function notApplied(row: LoadedReceipt): OperatingEvidenceApplication {
  return {
    jobId: row.jobId,
    athleteId: row.athleteId,
    receiptId: row.receiptId,
    appReportId: null,
    verificationStatus: "source_attested",
    applied: false,
    replayed: false,
  };
}

function appliedResult(
  row: LoadedReceipt,
  appReportId: string,
  replayed: boolean,
): OperatingEvidenceApplication {
  return {
    jobId: row.jobId,
    athleteId: row.athleteId,
    receiptId: row.receiptId,
    appReportId,
    verificationStatus: "source_attested",
    applied: true,
    replayed,
  };
}

async function bindReport(
  db: DbClient,
  row: LoadedReceipt,
  result: ValidatedExternalToolResult,
  expected: PreparedLinkedIntelligenceReport,
  reportId: string,
  sourceEnvironment: OperatingSourceEnvironment,
): Promise<OperatingEvidenceApplication> {
  const sources = sql.join(
    SOURCE_APPS.map((value) => sql`${value}`),
    sql`, `,
  );
  const environments = sql.join(
    SOURCE_ENVIRONMENTS.map((value) => sql`${value}`),
    sql`, `,
  );
  try {
    const recorded = await db.execute(sql`
      WITH locked AS (
        SELECT
          job.id AS job_id,
          job.athlete_id,
          job.correlation_id,
          job.state,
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
          job.proposal_version,
          ${operatingRecomputedPlanHashSql("job")} AS recomputed_hash,
          receipts.id AS receipt_id,
          receipts.app_report_id,
          receipts.verification_status,
          receipts.integrity_hash,
          receipts.source_system,
          receipts.idempotency_key,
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
            WHERE identity_row.source_app = ${expected.sourceApp}::text
              AND identity_row.external_athlete_id = ${expected.externalAthleteId}::text
              AND identity_row.athlete_id = job.athlete_id
              AND identity_row.status = 'linked'
          ) = 1 AS identity_ok,
          EXISTS (
            SELECT 1
            FROM app_reports AS report
            WHERE report.id = ${reportId}::uuid
              AND report.source_app = ${expected.sourceApp}::text
              AND report.idempotency_key = ${expected.idempotencyKey}::text
              AND report.event_id = ${expected.eventId}::text
              AND report.event_type = ${expected.eventType}::text
              AND report.schema_version = ${expected.schemaVersion}::text
              AND report.source_environment = ${expected.sourceEnvironment}::text
              AND report.external_athlete_id = ${expected.externalAthleteId}::text
              AND report.athlete_id = job.athlete_id
              AND report.identity_status = 'linked'
              AND report.processing_status = 'accepted'
              AND report.occurred_at = ${expected.occurredAt}::timestamptz
              AND report.reported_at = ${expected.reportedAt}::timestamptz
              AND report.payload = ${JSON.stringify(expected.payload)}::jsonb
              AND report.units = ${JSON.stringify(expected.units)}::jsonb
              AND report.provenance = ${JSON.stringify(expected.provenance)}::jsonb
              AND report.consent = ${JSON.stringify(expected.consent)}::jsonb
          ) AS report_ok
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
        SELECT locked.job_id, locked.athlete_id, locked.correlation_id, locked.receipt_id, locked.source_system
        FROM locked
        WHERE locked.state = 'waiting_external'
          AND locked.execution_status = 'waiting_external'
          AND locked.tool_status = 'completed'
          AND locked.verification_status = 'source_attested'
          AND locked.app_report_id IS NULL
          AND locked.recomputed_hash = locked.plan_hash
          AND locked.stored_plan_hash = locked.plan_hash
          AND locked.execution_plan_hash = locked.plan_hash
          AND locked.execution_proposal_version = locked.proposal_version::text
          AND locked.execution_integrity_hash = locked.integrity_hash
          AND locked.integrity_hash = ${row.integrityHash}::text
          AND locked.execution_key = locked.idempotency_key
          AND locked.execution_key = ${row.executionIdempotencyKey}::text
          AND locked.execution_source = locked.source_system
          AND locked.execution_source = ${expected.sourceApp}::text
          AND locked.execution_source IN (${sources})
          AND locked.execution_environment = ${sourceEnvironment}::text
          AND locked.execution_environment IN (${environments})
          AND locked.owner_ok
          AND locked.consent_ok
          AND locked.identity_ok
          AND locked.report_ok
      ),
      updated_receipt AS (
        UPDATE evidence_receipts AS receipts
        SET app_report_id = ${reportId}::uuid
        FROM eligible
        WHERE receipts.id = eligible.receipt_id
          AND receipts.verification_status = 'source_attested'
          AND receipts.app_report_id IS NULL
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
            'event', 'evidence_intelligence_ingested'::text,
            'receiptId', updated.id::text,
            'appReportId', ${reportId}::text,
            'sourceSystem', eligible.source_system,
            'eventId', ${result.eventId}::text
          )
        FROM updated_receipt AS updated
        JOIN eligible ON eligible.receipt_id = updated.id
        RETURNING id
      )
      SELECT
        CASE
          WHEN (SELECT count(*) FROM updated_receipt) = 1
            AND (SELECT count(*) FROM inserted_event) = 1 THEN 'bind'
          WHEN (SELECT count(*) FROM updated_receipt) = 0
            AND (SELECT count(*) FROM inserted_event) = 0
            AND (SELECT app_report_id FROM locked) = ${reportId}::uuid THEN 'replay'
          WHEN (SELECT count(*) FROM updated_receipt) = 0
            AND (SELECT count(*) FROM inserted_event) = 0
            AND (SELECT app_report_id FROM locked) IS NOT NULL THEN 'evidence_conflict'
          WHEN (SELECT count(*) FROM updated_receipt) = 0
            AND (SELECT count(*) FROM inserted_event) = 0 THEN 'not_applied'
          ELSE 'mismatch'
        END AS action,
        (SELECT count(*)::int FROM updated_receipt) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count
    `);
    const recordedRow = statementRows(recorded)[0];
    const action = asText(recordedRow?.action);
    if (action === "bind") {
      if (asInt(recordedRow?.updated_count) !== 1 || asInt(recordedRow?.event_count) !== 1) {
        throw new OperatingEvidenceApplicationError("Source-attested evidence was not applied", "evidence_failed");
      }
      return appliedResult(row, reportId, false);
    }
    if (action === "replay") return appliedResult(row, reportId, true);
    if (action === "evidence_conflict") conflictEvidence();
    if (action === "not_applied") return notApplied(row);
    throw new OperatingEvidenceApplicationError("Source-attested evidence was not applied", "evidence_failed");
  } catch (error) {
    rethrowApplicationFailure(error);
  }
}

export async function applySourceAttestedOperatingEvidence(
  db: DbClient,
  input: { jobId: string; athleteId: string },
  options: EvidenceApplicationOptions = {},
): Promise<OperatingEvidenceApplication> {
  assertEnabled(options);
  const row = await loadReceipt(db, input.jobId, input.athleteId);
  if (!row) rejectEvidence();
  const validated = validateOperatingToolResult(row.ingest, {
    executionIdempotencyKey: row.executionIdempotencyKey,
    sourceSystem: row.executionSourceSystem,
  });
  const hash = validated ? operatingToolResultIntegrityHash(validated) : null;
  if (!validated || !hash || !resultBound(row, validated, hash)) rejectEvidence();
  if (row.verificationStatus !== "source_attested") rejectEvidence();
  if (!planIntact(row) || !authorizationIntact(row)) rejectEvidence();
  const sourceEnvironment = operatingSourceEnvironment(row.executionSourceEnvironment);
  if (!sourceEnvironment) rejectEvidence();
  const candidate = candidateOperatingAppReport({
    result: validated,
    athleteId: row.athleteId,
    reportedAt: row.receivedAt,
    correlationId: row.correlationId,
    sourceEnvironment,
  });
  const contract = validateAppReport(candidate);
  if (!contract.ok) rejectEvidence();
  const expected = prepareLinkedIntelligenceReport(contract.data, row.athleteId);
  if (
    expected.athleteId !== row.athleteId ||
    expected.sourceApp !== row.executionSourceSystem ||
    expected.sourceEnvironment !== sourceEnvironment ||
    expected.identityStatus !== "linked" ||
    expected.processingStatus !== "accepted"
  ) {
    rejectEvidence();
  }
  let reports: Awaited<ReturnType<typeof loadCandidateReports>>;
  try {
    reports = await loadCandidateReports(db, expected);
  } catch (error) {
    rethrowApplicationFailure(error);
  }
  if (reports.some((report) => !reportMatches(report, expected))) conflictEvidence();
  const exact = reports.find((report) => reportMatches(report, expected)) ?? null;
  if (row.appReportId) {
    if (!exact || exact.id !== row.appReportId) conflictEvidence();
    return appliedResult(row, exact.id, true);
  }
  let reportId = exact?.id ?? null;
  if (!reportId) {
    try {
      reportId = await insertGuardedLinkedAppReport(db, {
        report: expected,
        jobId: row.jobId,
        athleteId: row.athleteId,
        receiptId: row.receiptId,
        userId: row.userId,
        consentId: row.consentId,
        integrityHash: row.integrityHash,
      });
    } catch (error) {
      rethrowApplicationFailure(error);
    }
    if (!reportId) {
      let raced: Awaited<ReturnType<typeof loadCandidateReports>>;
      try {
        raced = await loadCandidateReports(db, expected);
      } catch (error) {
        rethrowApplicationFailure(error);
      }
      if (raced.length === 0) return notApplied(row);
      if (raced.some((report) => !reportMatches(report, expected))) conflictEvidence();
      reportId = raced.find((report) => reportMatches(report, expected))?.id ?? null;
      if (!reportId) return notApplied(row);
    }
  }
  return bindReport(db, row, validated, expected, reportId, sourceEnvironment);
}
