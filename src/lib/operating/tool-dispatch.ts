import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingPlanHash, operatingPlanSchema } from "./planning";
import { operatingJobsEnabled } from "./policy";
import { redactErrorMessage, redactSecrets } from "./redact";
import { SOURCE_ENVIRONMENTS } from "@/lib/intelligence-spine/contract";
import { INTERNAL_SAFE_TASK_TYPES } from "./types";
import type { OperatingPlan, OperatingSourceEnvironment, OperatingToolAdapter } from "./types";

/**
 * Fenced tool dispatch.
 *
 * A PostgreSQL statement cannot include an external tool side effect.
 * The required order is: revalidate the lease and execution integrity,
 * persist the dispatch intent and stable idempotency key, commit, and
 * only then call the adapter. Outcome recording is a later statement.
 * Neon HTTP commits one statement at a time, so this module does not use
 * a transaction callback.
 *
 * Current owner access and operating consent must be valid when the
 * dispatch intent commits. After the adapter has been called, revoking
 * consent cannot undo that external request. Outcome recording stores
 * the factual result of the already-authorized dispatch.
 * Phase 2K must recheck current consent before applying evidence to
 * Athlete Graph or Intelligence, or before any new downstream side effect.
 *
 * Every real future OperatingTool adapter MUST honor
 * executionIdempotencyKey as its external request idempotency key.
 * If the external system cannot provide idempotent dispatch semantics,
 * that adapter is not safe for autonomous execution and must fail closed
 * until a safe adapter strategy exists.
 * This phase accepts only an injected adapter. It does not verify
 * evidence, complete the job, or schedule a retry.
 */
export class OperatingDispatchError extends Error {
  readonly code:
    | "disabled"
    | "invalid_worker"
    | "lease_lost"
    | "dispatch_in_progress"
    | "dispatch_conflict"
    | "dispatch_blocked"
    | "tool_dispatch_error"
    | "protocol_error"
    | "tool_result_conflict"
    | "dispatch_failed";

  constructor(message: string, code: OperatingDispatchError["code"]) {
    super(message);
    this.name = "OperatingDispatchError";
    this.code = code;
  }
}

export type DispatchOptions = {
  env?: Record<string, string | undefined>;
};

export type OperatingDispatchOutcome = {
  jobId: string;
  athleteId: string;
  state: "waiting_external";
  attempt: number;
  workerId: string;
  executionIdempotencyKey: string;
  toolStatus: "waiting" | "completed";
  sourceSystem: string;
  eventType: string;
  eventId: string;
  occurredAt: string;
  receiptId: string | null;
  integrityHash: string | null;
  replayed: boolean;
};

export type ValidatedExternalToolResult = {
  status: "waiting" | "completed";
  sourceSystem: string;
  externalAthleteId: string;
  eventType: string;
  eventId: string;
  idempotencyKey: string;
  occurredAt: string;
  subject: string;
  payload: Record<string, unknown>;
  units: Record<string, string> | null;
};

export type PreparedOperatingDispatch = {
  jobId: string;
  athleteId: string;
  workerId: string;
  attempt: number;
  correlationId: string;
  taskType: string;
  proposal: OperatingPlan;
  planHash: string;
  proposalVersion: number;
  executionIdempotencyKey: string;
  consentId: string;
  sourceEnvironment: OperatingSourceEnvironment;
};

const WORKER_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const OPERATIONAL_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const PAYLOAD_TEXT_MAX = 8000;

type JobAlias = "j" | "job";

type ExecutionIdempotencyInput = {
  jobId: string;
  taskType: string;
  planHash: string;
  proposalVersion: number;
};

function assertEnabled(options: DispatchOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingDispatchError("Operating jobs are disabled", "disabled");
  }
}

function prepareWorkerId(value: string): string {
  if (typeof value !== "string") {
    throw new OperatingDispatchError("Worker id is not valid", "invalid_worker");
  }
  const trimmed = value.trim();
  if (!WORKER_ID.test(trimmed) || redactSecrets(trimmed) !== trimmed) {
    throw new OperatingDispatchError("Worker id is not valid", "invalid_worker");
  }
  return trimmed;
}

/** Spine allowlist only. The tool payload cannot choose this value. */
export function operatingSourceEnvironment(value: unknown): OperatingSourceEnvironment | null {
  if (typeof value !== "string") return null;
  return (SOURCE_ENVIRONMENTS as readonly string[]).includes(value)
    ? (value as OperatingSourceEnvironment)
    : null;
}

function prepareAdapter(adapter: OperatingToolAdapter): {
  sourceSystem: string;
  sourceEnvironment: OperatingSourceEnvironment;
} {
  if (!adapter || typeof adapter.invoke !== "function" || typeof adapter.sourceSystem !== "string") {
    throw new OperatingDispatchError("Tool adapter is not valid", "dispatch_failed");
  }
  if (
    !OPERATIONAL_ID.test(adapter.sourceSystem) ||
    redactSecrets(adapter.sourceSystem) !== adapter.sourceSystem
  ) {
    throw new OperatingDispatchError("Tool adapter is not valid", "dispatch_failed");
  }
  const sourceEnvironment = operatingSourceEnvironment(adapter.sourceEnvironment);
  if (!sourceEnvironment) {
    throw new OperatingDispatchError("Tool adapter is not valid", "dispatch_failed");
  }
  return { sourceSystem: adapter.sourceSystem, sourceEnvironment };
}

/** Same plan-hash expression dispatch already uses. Evidence intake must not redefine it. */
export function operatingRecomputedPlanHashSql(alias: "j" | "job"): SQL {
  return recomputedHashSql(alias);
}

/** Same normalized plan checks dispatch already uses. */
export function operatingPlanValidSql(alias: "j" | "job"): SQL {
  return planValidSql(alias);
}

export function operatingExecutionIdempotencyCanonical(input: ExecutionIdempotencyInput): string {
  return JSON.stringify({
    version: 1,
    jobId: input.jobId,
    taskType: input.taskType,
    planHash: input.planHash,
    proposalVersion: input.proposalVersion,
  });
}

/** Stable across retries of the same authorized operation. Attempt and worker are excluded. */
export function operatingExecutionIdempotencyKey(input: ExecutionIdempotencyInput): string {
  const digest = createHash("sha256")
    .update(operatingExecutionIdempotencyCanonical(input), "utf8")
    .digest("hex");
  return `op_${digest}`;
}

function stableStringify(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (!value || typeof value !== "object") {
    throw new OperatingDispatchError("Tool result is not valid", "protocol_error");
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  return `{${entries
    .map(([key, child]) => `${JSON.stringify(key)}:${stableStringify(child)}`)
    .join(",")}}`;
}

/** Canonical JSON for the full redacted tool result. Key order does not change the text. */
export function canonicalOperatingToolResult(result: ValidatedExternalToolResult): string {
  return stableStringify({
    status: result.status,
    sourceSystem: result.sourceSystem,
    externalAthleteId: result.externalAthleteId,
    eventType: result.eventType,
    eventId: result.eventId,
    idempotencyKey: result.idempotencyKey,
    occurredAt: result.occurredAt,
    subject: result.subject,
    payload: result.payload,
    units: result.units,
  });
}

/** Integrity hash of the full redacted tool result, for a later verification phase. */
export function operatingToolResultIntegrityHash(result: ValidatedExternalToolResult): string {
  return createHash("sha256").update(canonicalOperatingToolResult(result), "utf8").digest("hex");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isJsonValue(value: unknown, depth: number): boolean {
  if (value === null) return true;
  if (typeof value === "string") return value.length <= 2000 && !/[\u0000-\u001f]/.test(value);
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  if (depth > 6) return false;
  if (Array.isArray(value)) {
    return value.length <= 32 && value.every((item) => isJsonValue(item, depth + 1));
  }
  if (!isPlainObject(value)) return false;
  const entries = Object.entries(value);
  if (entries.length > 32) return false;
  return entries.every(
    ([key, child]) =>
      key.length >= 1 &&
      key.length <= 128 &&
      key !== "__proto__" &&
      key !== "constructor" &&
      key !== "prototype" &&
      isJsonValue(child, depth + 1),
  );
}

function boundedText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  if (value.length < 1 || value.length > max) return null;
  if (/[\u0000-\u001f]/.test(value)) return null;
  return value;
}

function structureToolResult(
  value: unknown,
  expected: { executionIdempotencyKey: string; sourceSystem: string },
): ValidatedExternalToolResult | null {
  if (!isPlainObject(value)) return null;
  if (value.status !== "waiting" && value.status !== "completed") return null;
  if (typeof value.sourceSystem !== "string" || !OPERATIONAL_ID.test(value.sourceSystem)) return null;
  if (value.sourceSystem !== expected.sourceSystem) return null;
  const externalAthleteId = boundedText(value.externalAthleteId, 128);
  if (!externalAthleteId) return null;
  if (typeof value.eventType !== "string" || !OPERATIONAL_ID.test(value.eventType)) return null;
  if (typeof value.eventId !== "string" || !OPERATIONAL_ID.test(value.eventId)) return null;
  if (value.idempotencyKey !== expected.executionIdempotencyKey) return null;
  if (typeof value.occurredAt !== "string" || Number.isNaN(Date.parse(value.occurredAt))) return null;
  const subject = boundedText(value.subject, 300);
  if (!subject) return null;
  if (!isPlainObject(value.payload) || !isJsonValue(value.payload, 1)) return null;
  if (JSON.stringify(value.payload).length > PAYLOAD_TEXT_MAX) return null;
  let units: Record<string, string> | null = null;
  if (value.units !== undefined && value.units !== null) {
    if (!isPlainObject(value.units)) return null;
    const entries = Object.entries(value.units);
    if (entries.length > 16) return null;
    units = {};
    for (const [key, unit] of entries) {
      if (!OPERATIONAL_ID.test(key) || typeof unit !== "string" || unit.length < 1 || unit.length > 64) {
        return null;
      }
      units[key] = unit;
    }
  }
  return {
    status: value.status,
    sourceSystem: value.sourceSystem,
    externalAthleteId,
    eventType: value.eventType,
    eventId: value.eventId,
    idempotencyKey: expected.executionIdempotencyKey,
    occurredAt: new Date(value.occurredAt).toISOString(),
    subject,
    payload: value.payload,
    units,
  };
}

/**
 * Validate an untrusted adapter result, redact secrets, then validate again.
 * Returns null when the output must not be stored.
 */
export function validateOperatingToolResult(
  value: unknown,
  expected: { executionIdempotencyKey: string; sourceSystem: string },
): ValidatedExternalToolResult | null {
  const structured = structureToolResult(value, expected);
  if (!structured) return null;
  const redacted = redactSecrets(structured);
  return structureToolResult(redacted, expected);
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
      FROM operating_consents AS active_consent_check
      WHERE active_consent_check.id = ${job}.consent_id
        AND active_consent_check.athlete_id = ${job}.athlete_id
        AND active_consent_check.user_id = ${job}.user_id
        AND active_consent_check.status = 'active'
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

function internalSafeList(): SQL {
  return sql.join(
    INTERNAL_SAFE_TASK_TYPES.map((taskType) => sql`${taskType}`),
    sql`, `,
  );
}

function executionKeySql(alias: JobAlias): SQL {
  const job = table(alias);
  return sql`(
    'op_' || encode(sha256(convert_to(
      '{"version":1,"jobId":' || to_json(${job}.id::text)::text
      || ',"taskType":' || to_json(${job}.task_type)::text
      || ',"planHash":' || to_json(${job}.authorization_plan_hash)::text
      || ',"proposalVersion":' || to_json(${job}.proposal_version)::text
      || '}',
      'UTF8'
    )), 'hex')
  )`;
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
  if (isPlainObject(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return isPlainObject(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function rethrowDispatchFailure(error: unknown): never {
  if (error instanceof OperatingDispatchError) throw error;
  throw new OperatingDispatchError("Tool dispatch failed", "dispatch_failed");
}

function readStart(
  row: Record<string, unknown>,
  workerId: string,
  sourceEnvironment: OperatingSourceEnvironment,
): PreparedOperatingDispatch {
  const jobId = asText(row.job_id);
  const athleteId = asText(row.athlete_id);
  const consentId = asText(row.consent_id);
  const correlationId = asText(row.correlation_id);
  const taskType = asText(row.task_type);
  const planHash = asText(row.plan_hash);
  const proposalVersion = asInt(row.proposal_version);
  const attempt = asInt(row.attempt);
  const executionIdempotencyKey = asText(row.execution_key);
  const planSource = typeof row.plan === "string" ? asObject(row.plan) : row.plan;
  const proposal = operatingPlanSchema.safeParse(planSource);
  if (
    !jobId ||
    !athleteId ||
    !consentId ||
    !correlationId ||
    !taskType ||
    !planHash ||
    proposalVersion == null ||
    proposalVersion < 1 ||
    attempt == null ||
    attempt < 1 ||
    !executionIdempotencyKey ||
    !proposal.success ||
    operatingPlanHash(proposal.data) !== planHash ||
    executionIdempotencyKey !==
      operatingExecutionIdempotencyKey({
        jobId,
        taskType,
        planHash,
        proposalVersion,
      })
  ) {
    throw new OperatingDispatchError("Tool dispatch failed", "dispatch_failed");
  }
  return {
    jobId,
    athleteId,
    workerId,
    attempt,
    correlationId,
    taskType,
    proposal: proposal.data,
    planHash,
    proposalVersion,
    executionIdempotencyKey,
    consentId,
    sourceEnvironment,
  };
}

function readRecorded(
  row: Record<string, unknown>,
  workerId: string,
  attempt: number,
  sourceEnvironment: OperatingSourceEnvironment,
): OperatingDispatchOutcome {
  const execution = asObject(row.execution);
  const jobId = asText(row.job_id);
  const athleteId = asText(row.athlete_id);
  const executionKey = asText(row.execution_key);
  if (!execution || !jobId || !athleteId || !executionKey) {
    throw new OperatingDispatchError("Tool dispatch conflicts with the stored execution", "dispatch_conflict");
  }
  const toolStatus = execution.toolStatus;
  if (toolStatus !== "waiting" && toolStatus !== "completed") {
    throw new OperatingDispatchError("Tool dispatch conflicts with the stored execution", "dispatch_conflict");
  }
  const sourceSystem = boundedText(execution.sourceSystem, 128);
  const eventType = boundedText(execution.eventType, 128);
  const eventId = boundedText(execution.eventId, 128);
  const occurredAt = boundedText(execution.occurredAt, 64);
  const storedKey = asText(execution.idempotencyKey);
  const storedWorker = asText(execution.workerId);
  const attemptStarted = asInt(execution.attemptStarted);
  if (
    !sourceSystem ||
    !OPERATIONAL_ID.test(sourceSystem) ||
    !eventType ||
    !OPERATIONAL_ID.test(eventType) ||
    !eventId ||
    !OPERATIONAL_ID.test(eventId) ||
    !occurredAt ||
    Number.isNaN(Date.parse(occurredAt)) ||
    storedKey !== executionKey ||
    storedWorker !== workerId ||
    attemptStarted !== attempt ||
    execution.status !== "waiting_external" ||
    execution.sourceEnvironment !== sourceEnvironment
  ) {
    throw new OperatingDispatchError("Tool dispatch conflicts with the stored execution", "dispatch_conflict");
  }
  const receiptId = asText(row.receipt_id);
  const integrityHash = asText(execution.integrityHash);
  if (toolStatus === "waiting" && (receiptId || integrityHash)) {
    throw new OperatingDispatchError("Tool dispatch conflicts with the stored execution", "dispatch_conflict");
  }
  if (toolStatus === "completed" && (!receiptId || !integrityHash || !/^[0-9a-f]{64}$/.test(integrityHash))) {
    throw new OperatingDispatchError("Tool dispatch conflicts with the stored execution", "dispatch_conflict");
  }
  return {
    jobId,
    athleteId,
    state: "waiting_external",
    attempt,
    workerId,
    executionIdempotencyKey: executionKey,
    toolStatus,
    sourceSystem,
    eventType,
    eventId,
    occurredAt: new Date(occurredAt).toISOString(),
    receiptId: toolStatus === "completed" ? receiptId : null,
    integrityHash: toolStatus === "completed" ? integrityHash : null,
    replayed: true,
  };
}

export async function prepareOperatingToolDispatch(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    workerId: string;
    attempt: number;
    sourceEnvironment: OperatingSourceEnvironment;
  },
  options: DispatchOptions = {},
): Promise<{ kind: "start"; dispatch: PreparedOperatingDispatch } | { kind: "recorded"; outcome: OperatingDispatchOutcome }> {
  assertEnabled(options);
  const workerId = prepareWorkerId(input.workerId);
  const sourceEnvironment = operatingSourceEnvironment(input.sourceEnvironment);
  if (!sourceEnvironment) {
    throw new OperatingDispatchError("Tool adapter is not valid", "dispatch_failed");
  }
  if (!Number.isInteger(input.attempt) || input.attempt < 1) {
    throw new OperatingDispatchError("Execution lease is not active", "lease_lost");
  }
  const internalSafeTypes = internalSafeList();
  const attemptText = String(input.attempt);
  let row: Record<string, unknown> | undefined;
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
      classified AS (
        SELECT
          job.id,
          job.athlete_id,
          job.consent_id,
          job.state,
          job.locked_by,
          job.attempt_count,
          job.correlation_id,
          job.task_type,
          job.proposal_version,
          job.authorization_plan_hash,
          job.result_ref->'plan' AS plan,
          job.result_ref->'execution' AS execution,
          ${executionKeySql("job")} AS execution_key,
          (
            job.state = 'running'
            AND job.locked_by = ${workerId}::text
            AND job.attempt_count = ${input.attempt}::int
            AND EXISTS (SELECT 1 FROM owner_access)
            AND EXISTS (SELECT 1 FROM active_consent)
            AND ${commonIntegritySql("job", internalSafeTypes)}
          ) AS eligible
        FROM target_job AS job
        ${integrityLateral("job")}
      ),
      decision AS (
        SELECT
          classified.*,
          CASE
            WHEN classified.state = 'waiting_external'
              AND classified.execution->>'sourceEnvironment' IS DISTINCT FROM ${sourceEnvironment}::text
            THEN 'dispatch_conflict'
            WHEN classified.state = 'waiting_external'
              AND classified.execution->>'status' = 'waiting_external'
              AND classified.execution->>'idempotencyKey' = classified.execution_key
              AND classified.execution->>'workerId' = ${workerId}::text
              AND classified.execution->>'attemptStarted' = ${attemptText}::text
              AND classified.attempt_count = ${input.attempt}::int
              AND classified.execution->>'planHash' IS NOT DISTINCT FROM classified.authorization_plan_hash
              AND classified.execution->>'proposalVersion' IS NOT DISTINCT FROM classified.proposal_version::text
              AND classified.execution->>'sourceEnvironment' = ${sourceEnvironment}::text
              AND classified.execution->>'toolStatus' IN ('waiting', 'completed')
            THEN 'already_recorded'
            WHEN classified.state IS DISTINCT FROM 'running'
              OR classified.locked_by IS DISTINCT FROM ${workerId}::text
              OR classified.attempt_count IS DISTINCT FROM ${input.attempt}::int
            THEN 'lease_lost'
            WHEN classified.execution IS NULL
              OR jsonb_typeof(classified.execution) = 'null'
            THEN CASE WHEN classified.eligible IS TRUE THEN 'start' ELSE 'lease_lost' END
            WHEN classified.execution->>'idempotencyKey' IS DISTINCT FROM classified.execution_key
              OR classified.execution->>'planHash' IS DISTINCT FROM classified.authorization_plan_hash
              OR classified.execution->>'proposalVersion' IS DISTINCT FROM classified.proposal_version::text
            THEN 'dispatch_conflict'
            WHEN classified.execution->>'status' = 'dispatch_started'
              AND classified.execution->>'workerId' = ${workerId}::text
              AND classified.execution->>'attemptStarted' = ${attemptText}::text
            THEN 'dispatch_in_progress'
            WHEN classified.execution->>'status' IN ('dispatch_error', 'protocol_error')
              AND classified.execution->>'workerId' = ${workerId}::text
              AND classified.execution->>'attemptStarted' = ${attemptText}::text
            THEN 'dispatch_blocked'
            ELSE 'dispatch_conflict'
          END AS action
        FROM classified
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          result_ref = jsonb_set(
            jobs.result_ref,
            '{execution}',
            jsonb_build_object(
              'version', 1,
              'idempotencyKey', decision.execution_key,
              'status', 'dispatch_started',
              'planHash', jobs.authorization_plan_hash,
              'proposalVersion', jobs.proposal_version,
              'attemptStarted', jobs.attempt_count,
              'workerId', ${workerId}::text,
              'sourceEnvironment', ${sourceEnvironment}::text,
              'startedAt', to_jsonb(now())
            ),
            true
          ),
          updated_at = now()
        FROM decision
        WHERE jobs.id = decision.id
          AND decision.action = 'start'
        RETURNING jobs.id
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
          decision.id,
          decision.athlete_id,
          'running',
          'running',
          decision.correlation_id,
          jsonb_build_object(
            'event', 'tool_dispatch_started',
            'executionIdempotencyKey', decision.execution_key,
            'workerId', ${workerId}::text,
            'attempt', decision.attempt_count,
            'planHash', decision.authorization_plan_hash,
            'proposalVersion', decision.proposal_version
          )
        FROM decision
        JOIN updated_job ON updated_job.id = decision.id
        WHERE decision.action = 'start'
        RETURNING id
      )
      SELECT
        decision.action,
        decision.id AS job_id,
        decision.athlete_id,
        decision.consent_id,
        decision.correlation_id,
        decision.task_type,
        decision.proposal_version,
        decision.authorization_plan_hash AS plan_hash,
        decision.attempt_count AS attempt,
        decision.execution_key,
        decision.plan,
        decision.execution,
        decision.state,
        (
          SELECT receipts.id
          FROM evidence_receipts AS receipts
          WHERE receipts.job_id = decision.id
            AND receipts.athlete_id = decision.athlete_id
            AND receipts.idempotency_key = decision.execution_key
            AND receipts.source_system = decision.execution->>'sourceSystem'
            AND receipts.verification_status = 'held'
          LIMIT 1
        ) AS receipt_id,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count
      FROM decision
    `);
    row = statementRows(result)[0];
  } catch (error) {
    rethrowDispatchFailure(error);
  }

  if (!row) {
    throw new OperatingDispatchError("Execution lease is not active", "lease_lost");
  }
  const action = asText(row.action);
  if (action === "already_recorded") {
    return { kind: "recorded", outcome: readRecorded(row, workerId, input.attempt, sourceEnvironment) };
  }
  if (action === "dispatch_in_progress") {
    throw new OperatingDispatchError("Tool dispatch is already in progress", "dispatch_in_progress");
  }
  if (action === "dispatch_blocked") {
    throw new OperatingDispatchError(
      "Tool dispatch cannot be repeated for this attempt",
      "dispatch_blocked",
    );
  }
  if (action === "dispatch_conflict") {
    throw new OperatingDispatchError(
      "Tool dispatch conflicts with the stored execution",
      "dispatch_conflict",
    );
  }
  if (action !== "start") {
    throw new OperatingDispatchError("Execution lease is not active", "lease_lost");
  }
  if (asInt(row.updated_count) !== 1 || asInt(row.event_count) !== 1) {
    throw new OperatingDispatchError("Tool dispatch failed", "dispatch_failed");
  }
  let dispatch: PreparedOperatingDispatch;
  try {
    dispatch = readStart(row, workerId, sourceEnvironment);
  } catch (error) {
    rethrowDispatchFailure(error);
  }
  if (
    dispatch.jobId !== input.jobId ||
    dispatch.athleteId !== input.athleteId ||
    dispatch.attempt !== input.attempt ||
    dispatch.workerId !== workerId
  ) {
    throw new OperatingDispatchError("Tool dispatch failed", "dispatch_failed");
  }
  return { kind: "start", dispatch };
}

async function recordDispatchFailure(
  db: DbClient,
  dispatch: PreparedOperatingDispatch,
  status: "dispatch_error" | "protocol_error",
  errorCode: "tool_dispatch_error" | "protocol_error",
  errorMessage: string,
): Promise<void> {
  const message = redactErrorMessage(errorMessage).slice(0, 500);
  try {
    const result = await db.execute(sql`
      WITH target_job AS (
        SELECT job.id
        FROM operating_jobs AS job
        WHERE job.id = ${dispatch.jobId}::uuid
          AND job.athlete_id = ${dispatch.athleteId}::uuid
          AND job.state = 'running'
          AND job.locked_by = ${dispatch.workerId}::text
          AND job.attempt_count = ${dispatch.attempt}::int
          AND job.result_ref->'execution'->>'status' = 'dispatch_started'
          AND job.result_ref->'execution'->>'idempotencyKey' = ${dispatch.executionIdempotencyKey}::text
          AND job.result_ref->'execution'->>'workerId' = ${dispatch.workerId}::text
          AND job.result_ref->'execution'->>'attemptStarted' = ${String(dispatch.attempt)}::text
          AND job.result_ref->'execution'->>'planHash' = job.authorization_plan_hash
          AND job.authorization_plan_hash = ${dispatch.planHash}::text
          AND job.proposal_version = ${dispatch.proposalVersion}::int
        FOR UPDATE
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          result_ref = jsonb_set(
            jobs.result_ref,
            '{execution}',
            jsonb_build_object(
              'version', 1,
              'idempotencyKey', ${dispatch.executionIdempotencyKey}::text,
              'status', ${status}::text,
              'planHash', ${dispatch.planHash}::text,
              'proposalVersion', ${dispatch.proposalVersion}::int,
              'attemptStarted', ${dispatch.attempt}::int,
              'workerId', ${dispatch.workerId}::text,
              'sourceEnvironment', ${dispatch.sourceEnvironment}::text,
              'errorCode', ${errorCode}::text,
              'errorMessage', ${message}::text,
              'failedAt', to_jsonb(now())
            ),
            true
          ),
          updated_at = now()
        FROM target_job
        WHERE jobs.id = target_job.id
        RETURNING jobs.id
      )
      SELECT id FROM updated_job
    `);
    if (!statementRows(result)[0]) {
      throw new OperatingDispatchError("Execution lease is not active", "lease_lost");
    }
  } catch (error) {
    rethrowDispatchFailure(error);
  }
}

function executionReference(
  dispatch: PreparedOperatingDispatch,
  result: ValidatedExternalToolResult,
  integrityHash: string | null,
): SQL {
  const integrityValue = integrityHash ? sql`${integrityHash}::text` : sql`NULL::text`;
  return sql`jsonb_strip_nulls(jsonb_build_object(
    'version', 1,
    'status', 'waiting_external',
    'toolStatus', ${result.status}::text,
    'idempotencyKey', ${dispatch.executionIdempotencyKey}::text,
    'sourceSystem', ${result.sourceSystem}::text,
    'sourceEnvironment', ${dispatch.sourceEnvironment}::text,
    'eventType', ${result.eventType}::text,
    'eventId', ${result.eventId}::text,
    'occurredAt', ${result.occurredAt}::text,
    'attemptStarted', ${dispatch.attempt}::int,
    'workerId', ${dispatch.workerId}::text,
    'planHash', ${dispatch.planHash}::text,
    'proposalVersion', ${dispatch.proposalVersion}::int,
    'integrityHash', ${integrityValue}
  ))`;
}

function handoffEventDetail(
  dispatch: PreparedOperatingDispatch,
  result: ValidatedExternalToolResult,
): SQL {
  return sql`jsonb_build_object(
    'sourceSystem', ${result.sourceSystem}::text,
    'eventId', ${result.eventId}::text,
    'executionIdempotencyKey', ${dispatch.executionIdempotencyKey}::text,
    'toolStatus', ${result.status}::text,
    'attempt', ${dispatch.attempt}::int
  )`;
}

async function finalizeWaiting(
  db: DbClient,
  dispatch: PreparedOperatingDispatch,
  result: ValidatedExternalToolResult,
): Promise<OperatingDispatchOutcome> {
  try {
    const recorded = await db.execute(sql`
      WITH target_job AS (
        SELECT job.id
        FROM operating_jobs AS job
        WHERE job.id = ${dispatch.jobId}::uuid
          AND job.athlete_id = ${dispatch.athleteId}::uuid
          AND job.state = 'running'
          AND job.locked_by = ${dispatch.workerId}::text
          AND job.attempt_count = ${dispatch.attempt}::int
          AND job.authorization_plan_hash = ${dispatch.planHash}::text
          AND job.proposal_version = ${dispatch.proposalVersion}::int
          AND job.result_ref->'execution'->>'status' = 'dispatch_started'
          AND job.result_ref->'execution'->>'idempotencyKey' = ${dispatch.executionIdempotencyKey}::text
          AND job.result_ref->'execution'->>'workerId' = ${dispatch.workerId}::text
          AND job.result_ref->'execution'->>'attemptStarted' = ${String(dispatch.attempt)}::text
          AND job.result_ref->'execution'->>'planHash' = ${dispatch.planHash}::text
        FOR UPDATE
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          state = 'waiting_external',
          locked_by = NULL,
          heartbeat_at = now(),
          updated_at = now(),
          result_ref = jsonb_set(
            jobs.result_ref,
            '{execution}',
            ${executionReference(dispatch, result, null)},
            true
          )
        FROM target_job
        WHERE jobs.id = target_job.id
        RETURNING jobs.id, jobs.athlete_id, jobs.correlation_id, jobs.attempt_count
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
          'running',
          'waiting_external',
          updated.correlation_id,
          ${handoffEventDetail(dispatch, result)}
        FROM updated_job AS updated
        RETURNING id
      )
      SELECT
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count
    `);
    const row = statementRows(recorded)[0];
    if (!row || asInt(row.updated_count) !== 1 || asInt(row.event_count) !== 1) {
      throw new OperatingDispatchError("Execution lease is not active", "lease_lost");
    }
  } catch (error) {
    rethrowDispatchFailure(error);
  }
  return {
    jobId: dispatch.jobId,
    athleteId: dispatch.athleteId,
    state: "waiting_external",
    attempt: dispatch.attempt,
    workerId: dispatch.workerId,
    executionIdempotencyKey: dispatch.executionIdempotencyKey,
    toolStatus: "waiting",
    sourceSystem: result.sourceSystem,
    eventType: result.eventType,
    eventId: result.eventId,
    occurredAt: result.occurredAt,
    receiptId: null,
    integrityHash: null,
    replayed: false,
  };
}

async function finalizeCompleted(
  db: DbClient,
  dispatch: PreparedOperatingDispatch,
  result: ValidatedExternalToolResult,
): Promise<OperatingDispatchOutcome> {
  const integrityHash = operatingToolResultIntegrityHash(result);
  const ingest = JSON.stringify(result);
  let receiptId: string | null = null;
  try {
    const recorded = await db.execute(sql`
      WITH target_job AS (
        SELECT
          job.id,
          job.athlete_id,
          job.task_type,
          job.consent_id,
          job.correlation_id
        FROM operating_jobs AS job
        WHERE job.id = ${dispatch.jobId}::uuid
          AND job.athlete_id = ${dispatch.athleteId}::uuid
          AND job.state = 'running'
          AND job.locked_by = ${dispatch.workerId}::text
          AND job.attempt_count = ${dispatch.attempt}::int
          AND job.task_type = ${dispatch.taskType}::text
          AND job.authorization_plan_hash = ${dispatch.planHash}::text
          AND job.proposal_version = ${dispatch.proposalVersion}::int
          AND job.consent_id = ${dispatch.consentId}::uuid
          AND job.result_ref->'execution'->>'status' = 'dispatch_started'
          AND job.result_ref->'execution'->>'idempotencyKey' = ${dispatch.executionIdempotencyKey}::text
          AND job.result_ref->'execution'->>'workerId' = ${dispatch.workerId}::text
          AND job.result_ref->'execution'->>'attemptStarted' = ${String(dispatch.attempt)}::text
          AND job.result_ref->'execution'->>'planHash' = ${dispatch.planHash}::text
        FOR UPDATE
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
          target.id,
          target.athlete_id,
          ${result.sourceSystem}::text,
          target.task_type,
          'completed',
          ${result.occurredAt}::timestamptz,
          now(),
          ${result.subject}::text,
          ${result.eventId}::text,
          ${ingest}::jsonb,
          ${integrityHash}::text,
          target.consent_id,
          'held',
          NULL,
          ${dispatch.executionIdempotencyKey}::text
        FROM target_job AS target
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
        WHERE receipts.source_system = ${result.sourceSystem}::text
          AND receipts.idempotency_key = ${dispatch.executionIdempotencyKey}::text
      ),
      decision AS (
        SELECT
          CASE
            WHEN (SELECT count(*) FROM target_job) <> 1 THEN 'lease_lost'
            WHEN (SELECT count(*) FROM inserted_receipt) = 1 THEN 'record'
            WHEN (SELECT count(*) FROM preexisting_receipt) <> 1 THEN 'dispatch_failed'
            WHEN (SELECT integrity_hash FROM preexisting_receipt) IS DISTINCT FROM ${integrityHash}::text
              OR (SELECT job_id FROM preexisting_receipt) IS DISTINCT FROM (SELECT id FROM target_job)
              OR (SELECT athlete_id FROM preexisting_receipt) IS DISTINCT FROM (SELECT athlete_id FROM target_job)
              OR (SELECT verification_status FROM preexisting_receipt) IS DISTINCT FROM 'held'
            THEN 'tool_result_conflict'
            ELSE 'record'
          END AS action,
          COALESCE(
            (SELECT id FROM inserted_receipt),
            (SELECT id FROM preexisting_receipt)
          ) AS receipt_id
      ),
      updated_job AS (
        UPDATE operating_jobs AS jobs
        SET
          state = 'waiting_external',
          locked_by = NULL,
          heartbeat_at = now(),
          updated_at = now(),
          result_ref = jsonb_set(
            jobs.result_ref,
            '{execution}',
            ${executionReference(dispatch, result, integrityHash)},
            true
          )
        FROM target_job, decision
        WHERE jobs.id = target_job.id
          AND decision.action = 'record'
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
          'running',
          'waiting_external',
          updated.correlation_id,
          ${handoffEventDetail(dispatch, result)}
        FROM updated_job AS updated
        RETURNING id
      )
      SELECT
        decision.action,
        decision.receipt_id,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count
      FROM decision
    `);
    const row = statementRows(recorded)[0];
    const action = asText(row?.action);
    if (action === "tool_result_conflict") {
      throw new OperatingDispatchError("Tool result conflicts with stored evidence", "tool_result_conflict");
    }
    if (action === "lease_lost") {
      throw new OperatingDispatchError("Execution lease is not active", "lease_lost");
    }
    if (
      action !== "record" ||
      asInt(row?.updated_count) !== 1 ||
      asInt(row?.event_count) !== 1
    ) {
      throw new OperatingDispatchError("Tool dispatch failed", "dispatch_failed");
    }
    receiptId = asText(row?.receipt_id);
    if (!receiptId) {
      throw new OperatingDispatchError("Tool dispatch failed", "dispatch_failed");
    }
  } catch (error) {
    rethrowDispatchFailure(error);
  }
  return {
    jobId: dispatch.jobId,
    athleteId: dispatch.athleteId,
    state: "waiting_external",
    attempt: dispatch.attempt,
    workerId: dispatch.workerId,
    executionIdempotencyKey: dispatch.executionIdempotencyKey,
    toolStatus: "completed",
    sourceSystem: result.sourceSystem,
    eventType: result.eventType,
    eventId: result.eventId,
    occurredAt: result.occurredAt,
    receiptId,
    integrityHash,
    replayed: false,
  };
}

export async function invokeLeasedOperatingTool(
  db: DbClient,
  input: {
    jobId: string;
    athleteId: string;
    workerId: string;
    attempt: number;
  },
  adapter: OperatingToolAdapter,
  options: DispatchOptions = {},
): Promise<OperatingDispatchOutcome> {
  assertEnabled(options);
  const workerId = prepareWorkerId(input.workerId);
  const adapterConfig = prepareAdapter(adapter);
  const prepared = await prepareOperatingToolDispatch(
    db,
    {
      jobId: input.jobId,
      athleteId: input.athleteId,
      workerId,
      attempt: input.attempt,
      sourceEnvironment: adapterConfig.sourceEnvironment,
    },
    options,
  );
  if (prepared.kind === "recorded") return prepared.outcome;

  const dispatch = prepared.dispatch;
  let raw: unknown;
  try {
    raw = await adapter.invoke({
      jobId: dispatch.jobId,
      athleteId: dispatch.athleteId,
      taskType: dispatch.taskType,
      proposal: dispatch.proposal,
      correlationId: dispatch.correlationId,
      attempt: dispatch.attempt,
      executionIdempotencyKey: dispatch.executionIdempotencyKey,
    });
  } catch (error) {
    await recordDispatchFailure(
      db,
      dispatch,
      "dispatch_error",
      "tool_dispatch_error",
      redactErrorMessage(error),
    );
    throw new OperatingDispatchError("Tool dispatch failed", "tool_dispatch_error");
  }

  const validated = validateOperatingToolResult(raw, {
    executionIdempotencyKey: dispatch.executionIdempotencyKey,
    sourceSystem: adapterConfig.sourceSystem,
  });
  if (!validated) {
    await recordDispatchFailure(
      db,
      dispatch,
      "protocol_error",
      "protocol_error",
      "Tool result is not valid",
    );
    throw new OperatingDispatchError("Tool result is not valid", "protocol_error");
  }

  if (validated.status === "waiting") {
    return finalizeWaiting(db, dispatch, validated);
  }
  return finalizeCompleted(db, dispatch, validated);
}
