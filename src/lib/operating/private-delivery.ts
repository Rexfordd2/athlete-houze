import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { operatingJobsEnabled } from "./policy";
import {
  loadOperatingEvidenceFacts,
  operatingEvidenceBoundSql,
  type OperatingEvidenceFacts,
} from "./job-completion";

/**
 * Private task-completion delivery for one evidence-backed operating job.
 *
 * Creation and the audit event are one statement. Neon HTTP commits one
 * statement, so this does not use a transaction callback. The delivery id is
 * a deterministic UUID for (job, task_completion, version 1). The primary key
 * rejects a second insert. source_attested evidence is not operator review.
 *
 * listPrivateOperatingTaskDeliveries accepts actorUserId only when a trusted
 * server path has already resolved the internal user. A future API must
 * derive that id from the authenticated Clerk session. It must not treat a
 * client-supplied actorUserId as proof of identity. This module has no HTTP
 * route.
 */
export class OperatingPrivateDeliveryError extends Error {
  readonly code:
    | "disabled"
    | "not_found"
    | "unauthorized_athlete"
    | "consent_inactive"
    | "delivery_rejected"
    | "delivery_conflict"
    | "delivery_failed";

  constructor(message: string, code: OperatingPrivateDeliveryError["code"]) {
    super(message);
    this.name = "OperatingPrivateDeliveryError";
    this.code = code;
  }
}

export type PrivateDeliveryOptions = {
  env?: Record<string, string | undefined>;
};

export const PRIVATE_TASK_DELIVERY_KIND = "task_completion" as const;

export const PRIVATE_TASK_DELIVERY_TITLE = "Task completed";

export const PRIVATE_TASK_DELIVERY_BODY =
  "A source-attested result has been recorded for this completed task. Source attestation is not independent verification of athletic performance.";

export type PrivateOperatingTaskDelivery = {
  id: string;
  athleteId: string;
  jobId: string;
  kind: typeof PRIVATE_TASK_DELIVERY_KIND;
  title: string;
  body: string;
  evidenceIds: string[];
  sourceSystem: string;
};

export type PrivateOperatingTaskDeliveryResult = PrivateOperatingTaskDelivery & {
  replayed: boolean;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FAMILY_READ_SCOPE = "athlete_and_guardian";

/** Stable primary key for one task_completion delivery. Version nibble is 5. */
export function privateTaskDeliveryId(jobId: string): string {
  const hex = createHash("sha1")
    .update(`athlete-houze:operating:task_completion:v1:${jobId.trim().toLowerCase()}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function assertEnabled(options: PrivateDeliveryOptions): void {
  const enabled = options.env ? operatingJobsEnabled(options.env) : operatingJobsEnabled();
  if (!enabled) {
    throw new OperatingPrivateDeliveryError("Operating jobs are disabled", "disabled");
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

function asText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function asStringArray(value: unknown): string[] | null {
  const parsed = asJson(value);
  if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string" || item.length === 0)) {
    return null;
  }
  return parsed;
}

function rethrowDeliveryFailure(error: unknown): never {
  if (error instanceof OperatingPrivateDeliveryError) throw error;
  throw new OperatingPrivateDeliveryError("Private delivery was not created", "delivery_failed");
}

function readDelivery(row: Record<string, unknown> | undefined): PrivateOperatingTaskDelivery | null {
  const id = asText(row?.id);
  const athleteId = asText(row?.athlete_id);
  const jobId = asText(row?.job_id);
  const kind = asText(row?.kind);
  const title = asText(row?.title);
  const body = asText(row?.body);
  const sourceSystem = asText(row?.source_system);
  const evidenceIds = asStringArray(row?.evidence_ids);
  if (
    !id ||
    !athleteId ||
    !jobId ||
    kind !== PRIVATE_TASK_DELIVERY_KIND ||
    title !== PRIVATE_TASK_DELIVERY_TITLE ||
    body !== PRIVATE_TASK_DELIVERY_BODY ||
    !sourceSystem ||
    !evidenceIds
  ) {
    return null;
  }
  return {
    id,
    athleteId,
    jobId,
    kind: PRIVATE_TASK_DELIVERY_KIND,
    title,
    body,
    evidenceIds,
    sourceSystem,
  };
}

function sameDelivery(
  delivery: PrivateOperatingTaskDelivery,
  expected: { athleteId: string; jobId: string; receiptId: string; sourceSystem: string },
): boolean {
  return (
    delivery.athleteId === expected.athleteId &&
    delivery.jobId === expected.jobId &&
    delivery.evidenceIds.length === 1 &&
    delivery.evidenceIds[0] === expected.receiptId &&
    delivery.sourceSystem === expected.sourceSystem
  );
}

async function loadFacts(
  db: DbClient,
  jobId: string,
  athleteId: string,
): Promise<OperatingEvidenceFacts> {
  try {
    return await loadOperatingEvidenceFacts(db, { jobId, athleteId });
  } catch (error) {
    rethrowDeliveryFailure(error);
  }
}

async function rereadDelivery(
  db: DbClient,
  deliveryId: string,
  expected: { athleteId: string; jobId: string; receiptId: string; sourceSystem: string },
): Promise<PrivateOperatingTaskDeliveryResult> {
  try {
    const result = await db.execute(sql`
      SELECT
        delivery.id,
        delivery.athlete_id,
        delivery.job_id,
        delivery.kind,
        delivery.title,
        delivery.body,
        delivery.evidence_ids,
        delivery.source_system,
        EXISTS (
          SELECT 1
          FROM athlete_user_relationships AS owner_rel
          WHERE owner_rel.user_id = job.user_id
            AND owner_rel.athlete_id = job.athlete_id
            AND owner_rel.status = 'active'
            AND owner_rel.revoked_at IS NULL
        ) AS owner_ok,
        EXISTS (
          SELECT 1
          FROM operating_consents AS active_consent
          WHERE active_consent.id = job.consent_id
            AND active_consent.user_id = job.user_id
            AND active_consent.athlete_id = job.athlete_id
            AND active_consent.status = 'active'
        ) AS consent_ok
      FROM athlete_delivery_items AS delivery
      JOIN operating_jobs AS job
        ON job.id = delivery.job_id
       AND job.athlete_id = delivery.athlete_id
      WHERE delivery.id = ${deliveryId}::uuid
    `);
    const row = statementRows(result)[0];
    if (!row) {
      throw new OperatingPrivateDeliveryError("Private delivery was not created", "delivery_failed");
    }
    const ownerOk = row.owner_ok === true || row.owner_ok === "t" || row.owner_ok === "true";
    const consentOk = row.consent_ok === true || row.consent_ok === "t" || row.consent_ok === "true";
    if (!ownerOk) {
      throw new OperatingPrivateDeliveryError("Athlete access is not active", "unauthorized_athlete");
    }
    if (!consentOk) {
      throw new OperatingPrivateDeliveryError("Consent is not active for this athlete", "consent_inactive");
    }
    const delivery = readDelivery(row);
    if (!delivery) {
      throw new OperatingPrivateDeliveryError(
        "Private delivery conflicts with stored delivery",
        "delivery_conflict",
      );
    }
    if (!sameDelivery(delivery, expected)) {
      throw new OperatingPrivateDeliveryError(
        "Private delivery conflicts with stored delivery",
        "delivery_conflict",
      );
    }
    return { ...delivery, replayed: true };
  } catch (error) {
    rethrowDeliveryFailure(error);
  }
}

export async function createPrivateOperatingTaskDelivery(
  db: DbClient,
  input: { jobId: string; athleteId: string },
  options: PrivateDeliveryOptions = {},
): Promise<PrivateOperatingTaskDeliveryResult> {
  assertEnabled(options);
  const facts = await loadFacts(db, input.jobId, input.athleteId);
  const deliveryId = privateTaskDeliveryId(input.jobId);
  let recorded: Record<string, unknown> | undefined;
  try {
    const result = await db.execute(sql`
      WITH target_job AS (
        SELECT *
        FROM operating_jobs
        WHERE id = ${input.jobId}::uuid
          AND athlete_id = ${input.athleteId}::uuid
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
          AND rel.revoked_at IS NULL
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
      existing_delivery AS (
        SELECT delivery.*
        FROM athlete_delivery_items AS delivery
        WHERE delivery.id = ${deliveryId}::uuid
          AND (SELECT count(*) FROM active_consent) >= 0
        FOR UPDATE OF delivery
      ),
      evaluated AS (
        SELECT
          job.id AS job_id,
          job.athlete_id,
          job.correlation_id,
          job.state,
          job.evidence_ids,
          receipts.id AS receipt_id,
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
          evaluated.source_system
        FROM evaluated
        WHERE evaluated.bound_ok
          AND evaluated.state = 'completed'
          AND evaluated.evidence_ids @> jsonb_build_array(evaluated.receipt_id::text)
          AND EXISTS (SELECT 1 FROM authorized_actor)
          AND EXISTS (SELECT 1 FROM active_consent)
      ),
      matched_delivery AS (
        SELECT existing.id
        FROM existing_delivery AS existing
        JOIN eligible
          ON existing.athlete_id = eligible.athlete_id
         AND existing.job_id = eligible.job_id
         AND existing.kind = ${PRIVATE_TASK_DELIVERY_KIND}
         AND existing.title = ${PRIVATE_TASK_DELIVERY_TITLE}
         AND existing.body = ${PRIVATE_TASK_DELIVERY_BODY}
         AND existing.source_system = eligible.source_system
         AND existing.evidence_ids = jsonb_build_array(eligible.receipt_id::text)
      ),
      inserted_delivery AS (
        INSERT INTO athlete_delivery_items (
          id,
          athlete_id,
          job_id,
          kind,
          title,
          body,
          evidence_ids,
          source_system
        )
        SELECT
          ${deliveryId}::uuid,
          eligible.athlete_id,
          eligible.job_id,
          ${PRIVATE_TASK_DELIVERY_KIND},
          ${PRIVATE_TASK_DELIVERY_TITLE},
          ${PRIVATE_TASK_DELIVERY_BODY},
          jsonb_build_array(eligible.receipt_id::text),
          eligible.source_system
        FROM eligible
        WHERE NOT EXISTS (SELECT 1 FROM existing_delivery)
        ON CONFLICT (id) DO NOTHING
        RETURNING
          id,
          athlete_id,
          job_id,
          kind,
          title,
          body,
          evidence_ids,
          source_system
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
          'completed',
          'completed',
          eligible.correlation_id,
          jsonb_build_object(
            'event', 'private_task_delivery_created'::text,
            'deliveryId', inserted.id::text,
            'receiptId', eligible.receipt_id::text,
            'sourceSystem', eligible.source_system
          )
        FROM inserted_delivery AS inserted
        JOIN eligible ON eligible.job_id = inserted.job_id
        RETURNING id
      ),
      guarded AS (
        SELECT CASE
          WHEN (SELECT count(*) FROM inserted_delivery) = (SELECT count(*) FROM inserted_event)
           AND (SELECT count(*) FROM inserted_delivery) IN (0, 1)
          THEN 1
          ELSE (1 / (SELECT 0))
        END AS ok
      )
      SELECT
        (SELECT ok FROM guarded) AS guard_ok,
        CASE
          WHEN (SELECT count(*) FROM inserted_delivery) = 1
           AND (SELECT count(*) FROM inserted_event) = 1 THEN 'create'
          WHEN (SELECT count(*) FROM target_job) = 0 THEN 'not_found'
          WHEN (SELECT count(*) FROM authorized_actor) = 0 THEN 'unauthorized_athlete'
          WHEN (SELECT count(*) FROM active_consent) = 0 THEN 'consent_inactive'
          WHEN (SELECT count(*) FROM inserted_delivery) = 0
           AND (SELECT count(*) FROM inserted_event) = 0
           AND (SELECT count(*) FROM matched_delivery) = 1 THEN 'replay'
          WHEN (SELECT count(*) FROM inserted_delivery) = 0
           AND (SELECT count(*) FROM inserted_event) = 0
           AND (SELECT count(*) FROM existing_delivery) = 1 THEN 'delivery_conflict'
          WHEN (SELECT count(*) FROM inserted_delivery) = 0
           AND (SELECT count(*) FROM inserted_event) = 0
           AND (SELECT count(*) FROM eligible) = 1
           AND (SELECT count(*) FROM existing_delivery) = 0 THEN 'reread'
          WHEN (SELECT count(*) FROM inserted_delivery) = 0
           AND (SELECT count(*) FROM inserted_event) = 0 THEN 'delivery_rejected'
          ELSE 'mismatch'
        END AS action,
        COALESCE(
          (SELECT id FROM inserted_delivery),
          (SELECT id FROM matched_delivery)
        ) AS id,
        COALESCE(
          (SELECT athlete_id FROM inserted_delivery),
          (SELECT athlete_id FROM existing_delivery)
        ) AS athlete_id,
        COALESCE(
          (SELECT job_id FROM inserted_delivery),
          (SELECT job_id FROM existing_delivery)
        ) AS job_id,
        COALESCE(
          (SELECT kind FROM inserted_delivery),
          (SELECT kind FROM existing_delivery)
        ) AS kind,
        COALESCE(
          (SELECT title FROM inserted_delivery),
          (SELECT title FROM existing_delivery)
        ) AS title,
        COALESCE(
          (SELECT body FROM inserted_delivery),
          (SELECT body FROM existing_delivery)
        ) AS body,
        COALESCE(
          (SELECT evidence_ids FROM inserted_delivery),
          (SELECT evidence_ids FROM existing_delivery)
        ) AS evidence_ids,
        COALESCE(
          (SELECT source_system FROM inserted_delivery),
          (SELECT source_system FROM eligible),
          (SELECT source_system FROM existing_delivery)
        ) AS source_system,
        (SELECT receipt_id FROM evaluated) AS receipt_id
    `);
    recorded = statementRows(result)[0];
  } catch (error) {
    rethrowDeliveryFailure(error);
  }

  const action = asText(recorded?.action);
  const receiptId = asText(recorded?.receipt_id);
  const sourceSystem = asText(recorded?.source_system);
  if (action === "not_found") {
    throw new OperatingPrivateDeliveryError("Operating job was not found", "not_found");
  }
  if (action === "unauthorized_athlete") {
    throw new OperatingPrivateDeliveryError("Athlete access is not active", "unauthorized_athlete");
  }
  if (action === "consent_inactive") {
    throw new OperatingPrivateDeliveryError("Consent is not active for this athlete", "consent_inactive");
  }
  if (action === "delivery_conflict") {
    throw new OperatingPrivateDeliveryError(
      "Private delivery conflicts with stored delivery",
      "delivery_conflict",
    );
  }
  if (action === "delivery_rejected") {
    throw new OperatingPrivateDeliveryError("Private delivery was not created", "delivery_rejected");
  }
  if (action === "reread") {
    if (!receiptId || !sourceSystem) {
      throw new OperatingPrivateDeliveryError("Private delivery was not created", "delivery_failed");
    }
    return rereadDelivery(db, deliveryId, {
      athleteId: input.athleteId,
      jobId: input.jobId,
      receiptId,
      sourceSystem,
    });
  }
  const delivery = readDelivery(recorded);
  if (
    (action === "create" || action === "replay") &&
    delivery &&
    delivery.id === deliveryId &&
    receiptId &&
    sameDelivery(delivery, {
      athleteId: input.athleteId,
      jobId: input.jobId,
      receiptId,
      sourceSystem: delivery.sourceSystem,
    })
  ) {
    return { ...delivery, replayed: action === "replay" };
  }
  throw new OperatingPrivateDeliveryError("Private delivery was not created", "delivery_failed");
}

/**
 * Read private task_completion items for one athlete.
 *
 * actorUserId must already be the internal user id from trusted server
 * authentication. Do not pass an id taken from the client.
 */
export async function listPrivateOperatingTaskDeliveries(
  db: DbClient,
  input: { athleteId: string; actorUserId: string },
): Promise<PrivateOperatingTaskDelivery[]> {
  if (!UUID_RE.test(input.athleteId) || !UUID_RE.test(input.actorUserId)) return [];
  try {
    const result = await db.execute(sql`
      SELECT
        delivery.id,
        delivery.athlete_id,
        delivery.job_id,
        delivery.kind,
        delivery.title,
        delivery.body,
        delivery.evidence_ids,
        delivery.source_system
      FROM athlete_delivery_items AS delivery
      JOIN operating_jobs AS job
        ON job.id = delivery.job_id
       AND job.athlete_id = delivery.athlete_id
       AND job.athlete_id = ${input.athleteId}::uuid
      WHERE delivery.kind = ${PRIVATE_TASK_DELIVERY_KIND}
        AND delivery.athlete_id = ${input.athleteId}::uuid
        AND EXISTS (
          SELECT 1
          FROM users AS actor
          WHERE actor.id = ${input.actorUserId}::uuid
            AND actor.account_status = 'active'
        )
        AND EXISTS (
          SELECT 1
          FROM athlete_user_relationships AS reader
          WHERE reader.user_id = ${input.actorUserId}::uuid
            AND reader.athlete_id = job.athlete_id
            AND reader.status = 'active'
            AND reader.revoked_at IS NULL
            AND reader.relationship_type IN ('athlete_self', 'guardian')
            AND jsonb_typeof(reader.permission_scope->'read') = 'array'
            AND reader.permission_scope->'read' @> jsonb_build_array(${FAMILY_READ_SCOPE}::text)
        )
        AND EXISTS (
          SELECT 1
          FROM athlete_user_relationships AS owner_rel
          WHERE owner_rel.user_id = job.user_id
            AND owner_rel.athlete_id = job.athlete_id
            AND owner_rel.status = 'active'
            AND owner_rel.revoked_at IS NULL
        )
        AND EXISTS (
          SELECT 1
          FROM operating_consents AS active_consent
          WHERE active_consent.id = job.consent_id
            AND active_consent.user_id = job.user_id
            AND active_consent.athlete_id = job.athlete_id
            AND active_consent.status = 'active'
        )
      ORDER BY delivery.created_at, delivery.id
    `);
    return statementRows(result).flatMap((row) => {
      const delivery = readDelivery(row);
      return delivery ? [delivery] : [];
    });
  } catch (error) {
    if (error instanceof OperatingPrivateDeliveryError) throw error;
    throw new OperatingPrivateDeliveryError("Private delivery could not be read", "delivery_failed");
  }
}
