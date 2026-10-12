import { sql, type SQL } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  SOURCE_APPS,
  SOURCE_ENVIRONMENTS,
  validateAppReport,
} from "@/lib/intelligence-spine/contract";
import {
  linkedIntelligenceBodyHash,
  prepareLinkedIntelligenceReport,
  type PreparedLinkedIntelligenceReport,
} from "@/lib/intelligence-spine/ingest";
import { operatingJobsEnabled } from "./policy";
import {
  authorizationOkSql,
  candidateOperatingAppReport,
  executionKeySql,
} from "./evidence-verification";
import {
  operatingPlanValidSql,
  operatingRecomputedPlanHashSql,
  operatingSourceEnvironment,
  operatingToolResultIntegrityHash,
  validateOperatingToolResult,
} from "./tool-dispatch";

/**
 * Complete one waiting_external operating job from source-attested evidence.
 * source_attested means the stored result matches the authorized execution
 * and an accepted linked Intelligence report. It is not an operator review.
 *
 * The transition, evidence id append, and completion audit event are one
 * statement. Neon HTTP commits one statement, so this does not use a
 * transaction callback. Owner access and operating consent are locked in
 * that statement. No delivery, report, signal, graph, identity, or adapter
 * work is performed here.
 */
export class OperatingJobCompletionError extends Error {
  readonly code:
    | "disabled"
    | "not_found"
    | "unauthorized_athlete"
    | "consent_inactive"
    | "completion_rejected"
    | "completion_conflict"
    | "completion_failed";

  constructor(message: string, code: OperatingJobCompletionError["code"]) {
    super(message);
    this.name = "OperatingJobCompletionError";
    this.code = code;
  }
}

export type JobCompletionOptions = {
  env?: Record<string, string | undefined>;
};

export type OperatingJobCompletion = {
  jobId: string;
  athleteId: string;
  receiptId: string;
  appReportId: string;
  state: "completed";
  evidenceIds: string[];
  replayed: boolean;
};

type LoadedJob = {
  jobId: string;
  athleteId: string;
  correlationId: string;
  proposalVersion: number;
  executionIdempotencyKey: string;
  executionSourceSystem: string;
  executionSourceEnvironment: string;
  ingest: unknown;
  receivedAt: string;
  appReportId: string | null;
};

export type OperatingEvidenceFacts = {
  prepared: boolean;
  hash: string;
  ingest: string;
  report: PreparedLinkedIntelligenceReport | null;
  bodyHash: string;
};

const EMPTY_REPORT_TIME = "1970-01-01T00:00:00.000Z";

function assertEnabled(options: JobCompletionOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingJobCompletionError("Operating jobs are disabled", "disabled");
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

function asStringArray(value: unknown): string[] | null {
  const parsed = asJson(value);
  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string" || item.length === 0)) {
    return null;
  }
  return parsed;
}

function rethrowCompletionFailure(error: unknown): never {
  if (error instanceof OperatingJobCompletionError) throw error;
  throw new OperatingJobCompletionError("Operating job was not completed", "completion_failed");
}

function textList(values: readonly string[]): SQL {
  return sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );
}

function readLoaded(row: Record<string, unknown> | undefined): LoadedJob | null {
  if (!row) return null;
  const execution = asObject(asJson(row.execution));
  const proposalVersion = asInt(row.proposal_version);
  const receivedAt = asIso(row.received_at);
  const jobId = asText(row.job_id);
  const athleteId = asText(row.athlete_id);
  const correlationId = asText(row.correlation_id);
  const executionIdempotencyKey = asText(execution?.idempotencyKey);
  const executionSourceSystem = asText(execution?.sourceSystem);
  const executionSourceEnvironment = asText(execution?.sourceEnvironment);
  if (
    proposalVersion == null ||
    !receivedAt ||
    !jobId ||
    !athleteId ||
    !correlationId ||
    !executionIdempotencyKey ||
    !executionSourceSystem ||
    !executionSourceEnvironment
  ) {
    return null;
  }
  return {
    jobId,
    athleteId,
    correlationId,
    proposalVersion,
    executionIdempotencyKey,
    executionSourceSystem,
    executionSourceEnvironment,
    ingest: asJson(row.ingest_ref),
    receivedAt,
    appReportId: asText(row.app_report_id),
  };
}

async function loadJob(db: DbClient, jobId: string, athleteId: string): Promise<LoadedJob | null> {
  try {
    const result = await db.execute(sql`
      SELECT
        job.id AS job_id,
        job.athlete_id,
        job.correlation_id,
        job.proposal_version,
        job.result_ref->'execution' AS execution,
        receipts.ingest_ref,
        receipts.received_at,
        receipts.app_report_id
      FROM operating_jobs AS job
      LEFT JOIN evidence_receipts AS receipts
        ON receipts.job_id = job.id
       AND receipts.athlete_id = job.athlete_id
       AND receipts.idempotency_key = job.result_ref->'execution'->>'idempotencyKey'
       AND receipts.source_system = job.result_ref->'execution'->>'sourceSystem'
      WHERE job.id = ${jobId}::uuid
        AND job.athlete_id = ${athleteId}::uuid
    `);
    return readLoaded(statementRows(result)[0]);
  } catch (error) {
    rethrowCompletionFailure(error);
  }
}

function prepareFacts(row: LoadedJob | null): OperatingEvidenceFacts {
  const empty: OperatingEvidenceFacts = {
    prepared: false,
    hash: "",
    ingest: "{}",
    report: null,
    bodyHash: "",
  };
  if (!row || !row.appReportId) return empty;
  const validated = validateOperatingToolResult(row.ingest, {
    executionIdempotencyKey: row.executionIdempotencyKey,
    sourceSystem: row.executionSourceSystem,
  });
  if (!validated || validated.status !== "completed") return empty;
  const sourceEnvironment = operatingSourceEnvironment(row.executionSourceEnvironment);
  if (!sourceEnvironment) return empty;
  if (!(SOURCE_APPS as readonly string[]).includes(validated.sourceSystem)) return empty;
  const hash = operatingToolResultIntegrityHash(validated);
  const candidate = candidateOperatingAppReport({
    result: validated,
    athleteId: row.athleteId,
    reportedAt: row.receivedAt,
    correlationId: row.correlationId,
    sourceEnvironment,
  });
  const contract = validateAppReport(candidate);
  if (!contract.ok) return empty;
  const report = prepareLinkedIntelligenceReport(contract.data, row.athleteId);
  if (
    report.athleteId !== row.athleteId ||
    report.sourceApp !== row.executionSourceSystem ||
    report.sourceEnvironment !== sourceEnvironment ||
    report.identityStatus !== "linked" ||
    report.processingStatus !== "accepted" ||
    report.idempotencyKey !== validated.idempotencyKey
  ) {
    return empty;
  }
  return {
    prepared: true,
    hash,
    ingest: JSON.stringify(validated),
    report,
    bodyHash: linkedIntelligenceBodyHash(report),
  };
}

/** Integrity predicate shared with private delivery. Aliases must be `job` and `receipts`. */
export function operatingEvidenceBoundSql(facts: OperatingEvidenceFacts): SQL {
  const report = facts.report;
  const sources = textList(SOURCE_APPS);
  const environments = textList(SOURCE_ENVIRONMENTS);
  const prepared = facts.prepared ? sql`TRUE` : sql`FALSE`;
  const sourceApp = report?.sourceApp ?? "";
  const sourceEnvironment = report?.sourceEnvironment ?? "";
  const externalAthleteId = report?.externalAthleteId ?? "";
  const eventId = report?.eventId ?? "";
  const eventType = report?.eventType ?? "";
  const idempotencyKey = report?.idempotencyKey ?? "";
  const schemaVersion = report?.schemaVersion ?? "";
  const occurredAt = report?.occurredAt ?? EMPTY_REPORT_TIME;
  const reportedAt = report?.reportedAt ?? EMPTY_REPORT_TIME;
  const payload = JSON.stringify(report?.payload ?? {});
  const units = JSON.stringify(report?.units ?? {});
  const provenance = JSON.stringify(report?.provenance ?? {});
  const consent = JSON.stringify(report?.consent ?? {});
  const confidence = JSON.stringify(report?.confidence ?? {});
  return sql`(
    ${prepared}
    AND ${operatingPlanValidSql("job")}
    AND ${operatingRecomputedPlanHashSql("job")} = job.authorization_plan_hash
    AND job.result_ref->>'planHash' = job.authorization_plan_hash
    AND job.result_ref->'execution'->>'planHash' = job.authorization_plan_hash
    AND job.proposal_version >= 1
    AND job.result_ref->'execution'->>'proposalVersion' = job.proposal_version::text
    AND ${executionKeySql()} = job.result_ref->'execution'->>'idempotencyKey'
    AND ${executionKeySql()} = receipts.idempotency_key
    AND ${authorizationOkSql()}
    AND job.result_ref->'execution'->>'status' = 'waiting_external'
    AND job.result_ref->'execution'->>'toolStatus' = 'completed'
    AND receipts.id IS NOT NULL
    AND receipts.job_id = job.id
    AND receipts.athlete_id = job.athlete_id
    AND receipts.status = 'completed'
    AND receipts.verification_status = 'source_attested'
    AND receipts.app_report_id IS NOT NULL
    AND receipts.consent_id = job.consent_id
    AND receipts.task_type = job.task_type
    AND receipts.source_system = job.result_ref->'execution'->>'sourceSystem'
    AND receipts.source_system IN (${sources})
    AND receipts.source_system = ${sourceApp}::text
    AND job.result_ref->'execution'->>'sourceEnvironment' = ${sourceEnvironment}::text
    AND job.result_ref->'execution'->>'sourceEnvironment' IN (${environments})
    AND receipts.integrity_hash = job.result_ref->'execution'->>'integrityHash'
    AND receipts.integrity_hash = ${facts.hash}::text
    AND receipts.ingest_ref = ${facts.ingest}::jsonb
    AND jsonb_typeof(job.evidence_ids) = 'array'
    AND (
      SELECT count(*)
      FROM athlete_external_identities AS identity_row
      WHERE identity_row.source_app = ${sourceApp}::text
        AND identity_row.external_athlete_id = ${externalAthleteId}::text
        AND identity_row.athlete_id = job.athlete_id
        AND identity_row.status = 'linked'
    ) = 1
    AND EXISTS (
      SELECT 1
      FROM app_reports AS report
      WHERE report.id = receipts.app_report_id
        AND report.source_app = ${sourceApp}::text
        AND report.athlete_id = job.athlete_id
        AND report.external_athlete_id = ${externalAthleteId}::text
        AND report.event_id = ${eventId}::text
        AND report.event_type = ${eventType}::text
        AND report.source_environment = ${sourceEnvironment}::text
        AND report.idempotency_key = ${idempotencyKey}::text
        AND report.schema_version = ${schemaVersion}::text
        AND report.identity_status = 'linked'
        AND report.processing_status = 'accepted'
        AND report.occurred_at = ${occurredAt}::timestamptz
        AND report.reported_at = ${reportedAt}::timestamptz
        AND report.payload = ${payload}::jsonb
        AND report.units = ${units}::jsonb
        AND report.provenance = ${provenance}::jsonb
        AND report.consent = ${consent}::jsonb
        AND report.confidence = ${confidence}::jsonb
        AND report.raw_body_hash = ${facts.bodyHash}::text
    )
  )`;
}

export async function loadOperatingEvidenceFacts(
  db: DbClient,
  input: { jobId: string; athleteId: string },
): Promise<OperatingEvidenceFacts> {
  const loaded = await loadJob(db, input.jobId, input.athleteId);
  return prepareFacts(loaded);
}

function completionStatement(jobId: string, athleteId: string, facts: OperatingEvidenceFacts): SQL {
  return sql`
    WITH target_job AS (
      SELECT *
      FROM operating_jobs
      WHERE id = ${jobId}::uuid
        AND athlete_id = ${athleteId}::uuid
      FOR UPDATE
    ),
    locked_receipt AS (
      SELECT receipts.*
      FROM evidence_receipts AS receipts
      JOIN target_job AS job
        ON receipts.job_id = job.id
       AND receipts.athlete_id = job.athlete_id
       AND receipts.idempotency_key = job.result_ref->'execution'->>'idempotencyKey'
       AND receipts.source_system = job.result_ref->'execution'->>'sourceSystem'
      FOR UPDATE OF receipts
    ),
    authorized_actor AS MATERIALIZED (
      SELECT rel.user_id
      FROM athlete_user_relationships AS rel
      JOIN target_job AS job
        ON rel.user_id = job.user_id
       AND rel.athlete_id = job.athlete_id
      WHERE rel.status = 'active'
        AND (SELECT count(*) FROM locked_receipt) >= 0
      FOR UPDATE OF rel
      LIMIT 1
    ),
    active_consent AS MATERIALIZED (
      SELECT consent.id
      FROM operating_consents AS consent
      JOIN target_job AS job
        ON consent.id = job.consent_id
       AND consent.athlete_id = job.athlete_id
       AND consent.user_id = job.user_id
      WHERE consent.status = 'active'
        AND (SELECT count(*) FROM authorized_actor) >= 0
      FOR UPDATE OF consent
    ),
    evaluated AS (
      SELECT
        job.id AS job_id,
        job.athlete_id,
        job.correlation_id,
        job.state,
        job.locked_by,
        job.evidence_ids,
        receipts.id AS receipt_id,
        receipts.app_report_id,
        receipts.source_system,
        ${operatingEvidenceBoundSql(facts)} AS bound_ok
      FROM target_job AS job
      LEFT JOIN locked_receipt AS receipts
        ON (SELECT count(*) FROM locked_receipt) = 1
    ),
    eligible AS (
      SELECT
        evaluated.job_id,
        evaluated.athlete_id,
        evaluated.correlation_id,
        evaluated.receipt_id,
        evaluated.app_report_id,
        evaluated.source_system
      FROM evaluated
      WHERE evaluated.bound_ok
        AND evaluated.state = 'waiting_external'
        AND evaluated.locked_by IS NULL
        AND EXISTS (SELECT 1 FROM authorized_actor)
        AND EXISTS (SELECT 1 FROM active_consent)
    ),
    updated_job AS (
      UPDATE operating_jobs AS jobs
      SET
        state = 'completed',
        evidence_ids = CASE
          WHEN jobs.evidence_ids @> jsonb_build_array(eligible.receipt_id::text)
          THEN jobs.evidence_ids
          ELSE jobs.evidence_ids || jsonb_build_array(eligible.receipt_id::text)
        END,
        updated_at = now()
      FROM eligible
      WHERE jobs.id = eligible.job_id
        AND jobs.state = 'waiting_external'
        AND jobs.locked_by IS NULL
      RETURNING jobs.id, jobs.evidence_ids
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
        'completed',
        eligible.correlation_id,
        jsonb_build_object(
          'event', 'operating_job_completed'::text,
          'receiptId', eligible.receipt_id::text,
          'appReportId', eligible.app_report_id::text,
          'sourceSystem', eligible.source_system,
          'verificationStatus', 'source_attested'::text
        )
      FROM updated_job AS updated
      JOIN eligible ON eligible.job_id = updated.id
      RETURNING id
    ),
    guarded AS (
      SELECT CASE
        WHEN (SELECT count(*) FROM updated_job) = (SELECT count(*) FROM inserted_event)
         AND (SELECT count(*) FROM updated_job) IN (0, 1)
        THEN 1
        ELSE (1 / (SELECT 0))
      END AS ok
    )
    SELECT
      (SELECT ok FROM guarded) AS guard_ok,
      CASE
        WHEN (SELECT count(*) FROM updated_job) = 1
         AND (SELECT count(*) FROM inserted_event) = 1 THEN 'complete'
        WHEN (SELECT count(*) FROM target_job) = 0 THEN 'not_found'
        WHEN (SELECT count(*) FROM authorized_actor) = 0 THEN 'unauthorized_athlete'
        WHEN (SELECT count(*) FROM active_consent) = 0 THEN 'consent_inactive'
        WHEN (SELECT count(*) FROM updated_job) = 0
         AND (SELECT count(*) FROM inserted_event) = 0
         AND (SELECT bound_ok FROM evaluated)
         AND (SELECT state FROM evaluated) = 'completed'
         AND (SELECT evidence_ids FROM evaluated) @> jsonb_build_array((SELECT receipt_id FROM evaluated)::text)
         AND (SELECT count(*) FROM authorized_actor) = 1
         AND (SELECT count(*) FROM active_consent) = 1 THEN 'replay'
        WHEN (SELECT count(*) FROM updated_job) = 0
         AND (SELECT count(*) FROM inserted_event) = 0
         AND (SELECT state FROM evaluated) = 'completed' THEN 'completion_conflict'
        WHEN (SELECT count(*) FROM updated_job) = 0
         AND (SELECT count(*) FROM inserted_event) = 0 THEN 'completion_rejected'
        ELSE 'mismatch'
      END AS action,
      (SELECT count(*)::int FROM updated_job) AS updated_count,
      (SELECT count(*)::int FROM inserted_event) AS event_count,
      CASE
        WHEN (SELECT count(*) FROM updated_job) = 1 THEN (SELECT evidence_ids FROM updated_job)
        ELSE (SELECT evidence_ids FROM evaluated)
      END AS evidence_ids,
      (SELECT receipt_id FROM evaluated) AS receipt_id,
      (SELECT app_report_id FROM evaluated) AS app_report_id
  `;
}

function completionFromRow(
  row: Record<string, unknown> | undefined,
  jobId: string,
  athleteId: string,
): OperatingJobCompletion {
  const action = asText(row?.action);
  const evidenceIds = asStringArray(row?.evidence_ids);
  const receiptId = asText(row?.receipt_id);
  const appReportId = asText(row?.app_report_id);
  if (action === "not_found") {
    throw new OperatingJobCompletionError("Operating job was not found", "not_found");
  }
  if (action === "unauthorized_athlete") {
    throw new OperatingJobCompletionError("Athlete access is not active", "unauthorized_athlete");
  }
  if (action === "consent_inactive") {
    throw new OperatingJobCompletionError("Consent is not active for this athlete", "consent_inactive");
  }
  if (action === "completion_conflict") {
    throw new OperatingJobCompletionError(
      "Operating job completion conflicts with stored evidence",
      "completion_conflict",
    );
  }
  if (action === "completion_rejected") {
    throw new OperatingJobCompletionError("Operating job cannot be completed", "completion_rejected");
  }
  if (
    (action === "complete" || action === "replay") &&
    evidenceIds &&
    receiptId &&
    appReportId &&
    evidenceIds.includes(receiptId) &&
    (action === "replay" || (asInt(row?.updated_count) === 1 && asInt(row?.event_count) === 1))
  ) {
    return {
      jobId,
      athleteId,
      receiptId,
      appReportId,
      state: "completed",
      evidenceIds,
      replayed: action === "replay",
    };
  }
  throw new OperatingJobCompletionError("Operating job was not completed", "completion_failed");
}

export async function completeEvidenceBackedOperatingJob(
  db: DbClient,
  input: { jobId: string; athleteId: string },
  options: JobCompletionOptions = {},
): Promise<OperatingJobCompletion> {
  assertEnabled(options);
  const facts = await loadOperatingEvidenceFacts(db, input);
  let recorded: Record<string, unknown> | undefined;
  try {
    const result = await db.execute(completionStatement(input.jobId, input.athleteId, facts));
    recorded = statementRows(result)[0];
  } catch (error) {
    rethrowCompletionFailure(error);
  }
  return completionFromRow(recorded, input.jobId, input.athleteId);
}
