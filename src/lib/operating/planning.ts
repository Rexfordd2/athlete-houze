import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { DbClient } from "@/db/client";
import { operatingJobs } from "@/db/schema";
import { operatingJobsEnabled } from "./policy";
import { redactSecrets } from "./redact";
import type { OperatingPlan } from "./types";

/**
 * Durable planning boundary. Begin planning and record a proposal are
 * separate statements so a later provider call can sit between them.
 * Each statement checks the current athlete relationship and consent.
 * Neon HTTP runs one statement as one transaction, so neither write uses
 * a transaction callback. Consent scope is not mapped per task type.
 */
export class OperatingPlanningError extends Error {
  readonly code:
    | "disabled"
    | "not_found"
    | "unauthorized_athlete"
    | "consent_inactive"
    | "invalid_state"
    | "provider_conflict"
    | "proposal_conflict"
    | "invalid_proposal"
    | "planning_failed";

  constructor(message: string, code: OperatingPlanningError["code"]) {
    super(message);
    this.name = "OperatingPlanningError";
    this.code = code;
  }
}

const planText = (max: number) => z.string().trim().min(1).max(max);

export const operatingPlanSchema = z.object({
  summary: planText(500),
  steps: z.array(planText(200)).min(1).max(8),
  proposedAction: planText(500),
  nextAction: z.string().trim().max(300).nullable(),
});

const PROVIDER_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export type PlanningOptions = {
  env?: Record<string, string | undefined>;
};

export type OperatingJobRow = typeof operatingJobs.$inferSelect;

type TransitionGate = {
  jobCount: number;
  actorCount: number;
  consentCount: number;
  updatedCount: number;
  priorState: string | null;
  priorProvider: string | null;
  priorResult: unknown;
};

function assertEnabled(options: PlanningOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingPlanningError("Operating jobs are disabled", "disabled");
  }
}

function prepareProviderName(value: string): string {
  const trimmed = value.trim();
  const redacted = redactSecrets(trimmed);
  if (typeof redacted !== "string" || redacted !== trimmed || !PROVIDER_NAME.test(trimmed)) {
    throw new OperatingPlanningError("Provider name is not valid", "planning_failed");
  }
  return trimmed;
}

function parsePlan(value: unknown): OperatingPlan {
  const parsed = operatingPlanSchema.safeParse(value);
  if (!parsed.success) {
    throw new OperatingPlanningError("Proposal is not valid", "invalid_proposal");
  }
  return parsed.data;
}

export function operatingPlanHash(plan: OperatingPlan): string {
  const canonical = JSON.stringify({
    summary: plan.summary,
    steps: plan.steps,
    proposedAction: plan.proposedAction,
    nextAction: plan.nextAction,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

/** Validate, redact, and hash a proposal. Nothing is written. */
export function prepareOperatingPlan(value: unknown): { plan: OperatingPlan; planHash: string } {
  const parsed = parsePlan(value);
  const redacted = redactSecrets(parsed);
  const plan = parsePlan(redacted);
  return { plan, planHash: operatingPlanHash(plan) };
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

function readGate(result: unknown): TransitionGate {
  const [row] = statementRows(result);
  if (!row) {
    throw new OperatingPlanningError("Operating plan was not recorded", "planning_failed");
  }
  const jobCount = Number(row.job_count ?? Number.NaN);
  const actorCount = Number(row.actor_count ?? Number.NaN);
  const consentCount = Number(row.consent_count ?? Number.NaN);
  const updatedCount = Number(row.updated_count ?? Number.NaN);
  if (![jobCount, actorCount, consentCount, updatedCount].every(Number.isFinite)) {
    throw new OperatingPlanningError("Operating plan was not recorded", "planning_failed");
  }
  return {
    jobCount,
    actorCount,
    consentCount,
    updatedCount,
    priorState: typeof row.prior_state === "string" ? row.prior_state : null,
    priorProvider: typeof row.prior_provider === "string" ? row.prior_provider : null,
    priorResult: row.prior_result ?? null,
  };
}

function requireCurrentAccess(gate: TransitionGate): void {
  if (gate.jobCount < 1) {
    throw new OperatingPlanningError("Operating job was not found", "not_found");
  }
  if (gate.actorCount < 1) {
    throw new OperatingPlanningError("Athlete access is not active", "unauthorized_athlete");
  }
  if (gate.consentCount < 1) {
    throw new OperatingPlanningError("Consent is not active for this athlete", "consent_inactive");
  }
}

function storedPlanHash(resultRef: unknown): string | null {
  try {
    const value = typeof resultRef === "string" ? JSON.parse(resultRef) : resultRef;
    if (!value || typeof value !== "object") return null;
    const hash = (value as { planHash?: unknown }).planHash;
    return typeof hash === "string" ? hash : null;
  } catch {
    return null;
  }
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

function rethrowPlanningFailure(error: unknown): never {
  if (error instanceof OperatingPlanningError) throw error;
  throw new OperatingPlanningError("Operating plan was not recorded", "planning_failed");
}

export async function beginOperatingPlanning(
  db: DbClient,
  input: { jobId: string; athleteId: string; providerName: string },
  options: PlanningOptions = {},
): Promise<OperatingJobRow> {
  assertEnabled(options);
  const providerName = prepareProviderName(input.providerName);
  const detail = JSON.stringify({ provider: providerName });

  let gate: TransitionGate;
  try {
    const result = await db.execute(sql`
      WITH target_job AS (
        SELECT id, athlete_id, user_id, consent_id, state, provider, correlation_id
        FROM operating_jobs
        WHERE id = ${input.jobId}::uuid
          AND athlete_id = ${input.athleteId}::uuid
        FOR UPDATE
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
      updated_job AS (
        UPDATE operating_jobs
        SET
          state = 'planning',
          provider = ${providerName},
          heartbeat_at = now(),
          updated_at = now()
        WHERE id = (
          SELECT j.id
          FROM target_job AS j
          WHERE j.state = 'queued'
            AND EXISTS (SELECT 1 FROM authorized_actor)
            AND EXISTS (SELECT 1 FROM active_consent)
        )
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
        SELECT id, athlete_id, 'queued', 'planning', correlation_id, ${detail}::jsonb
        FROM updated_job
        RETURNING id
      )
      SELECT
        (SELECT count(*)::int FROM target_job) AS job_count,
        (SELECT count(*)::int FROM authorized_actor) AS actor_count,
        (SELECT count(*)::int FROM active_consent) AS consent_count,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count,
        (SELECT state FROM target_job) AS prior_state,
        (SELECT provider FROM target_job) AS prior_provider
    `);
    gate = readGate(result);
  } catch (error) {
    rethrowPlanningFailure(error);
  }

  requireCurrentAccess(gate);
  if (gate.updatedCount > 0) {
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job) {
      throw new OperatingPlanningError("Operating plan was not recorded", "planning_failed");
    }
    return job;
  }
  if (
    (gate.priorState === "planning" || gate.priorState === "awaiting_authorization") &&
    gate.priorProvider === providerName
  ) {
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job) {
      throw new OperatingPlanningError("Operating plan was not recorded", "planning_failed");
    }
    return job;
  }
  if (gate.priorState === "planning" || gate.priorState === "awaiting_authorization") {
    throw new OperatingPlanningError("Provider does not match the planning job", "provider_conflict");
  }
  throw new OperatingPlanningError("Operating job is not in the required state", "invalid_state");
}

export async function recordOperatingProposal(
  db: DbClient,
  input: { jobId: string; athleteId: string; plan: unknown },
  options: PlanningOptions = {},
): Promise<OperatingJobRow> {
  assertEnabled(options);
  const prepared = prepareOperatingPlan(input.plan);
  const persisted = JSON.stringify({ plan: prepared.plan, planHash: prepared.planHash });
  const detail = JSON.stringify({ planHash: prepared.planHash, proposalVersion: 1 });

  let gate: TransitionGate;
  try {
    const result = await db.execute(sql`
      WITH target_job AS (
        SELECT
          id,
          athlete_id,
          user_id,
          consent_id,
          state,
          provider,
          correlation_id,
          result_ref
        FROM operating_jobs
        WHERE id = ${input.jobId}::uuid
          AND athlete_id = ${input.athleteId}::uuid
        FOR UPDATE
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
      updated_job AS (
        UPDATE operating_jobs
        SET
          state = 'awaiting_authorization',
          proposal_version = 1,
          result_ref = ${persisted}::jsonb,
          heartbeat_at = now(),
          updated_at = now()
        WHERE id = (
          SELECT j.id
          FROM target_job AS j
          WHERE j.state = 'planning'
            AND EXISTS (SELECT 1 FROM authorized_actor)
            AND EXISTS (SELECT 1 FROM active_consent)
        )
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
        SELECT id, athlete_id, 'planning', 'awaiting_authorization', correlation_id, ${detail}::jsonb
        FROM updated_job
        RETURNING id
      )
      SELECT
        (SELECT count(*)::int FROM target_job) AS job_count,
        (SELECT count(*)::int FROM authorized_actor) AS actor_count,
        (SELECT count(*)::int FROM active_consent) AS consent_count,
        (SELECT count(*)::int FROM updated_job) AS updated_count,
        (SELECT count(*)::int FROM inserted_event) AS event_count,
        (SELECT state FROM target_job) AS prior_state,
        (SELECT provider FROM target_job) AS prior_provider,
        (SELECT result_ref FROM target_job) AS prior_result
    `);
    gate = readGate(result);
  } catch (error) {
    rethrowPlanningFailure(error);
  }

  requireCurrentAccess(gate);
  if (gate.updatedCount > 0) {
    const job = await loadJob(db, input.jobId, input.athleteId);
    if (!job) {
      throw new OperatingPlanningError("Operating plan was not recorded", "planning_failed");
    }
    return job;
  }
  if (gate.priorState === "awaiting_authorization") {
    if (storedPlanHash(gate.priorResult) === prepared.planHash) {
      const job = await loadJob(db, input.jobId, input.athleteId);
      if (!job) {
        throw new OperatingPlanningError("Operating plan was not recorded", "planning_failed");
      }
      return job;
    }
    throw new OperatingPlanningError(
      "Proposal does not match the stored proposal",
      "proposal_conflict",
    );
  }
  throw new OperatingPlanningError("Operating job is not in the required state", "invalid_state");
}
