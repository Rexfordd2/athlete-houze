/**
 * Durable Houze outbox. Delivery status is the outbox row, not an in-memory flag.
 */
import { parseRecruitingTransferEvent, type RecruitingTransferEvent, type BoundRecruitingTransferAck } from "./contract";
import type { Queryable } from "./nil-receiver";

export type OutboxRow = {
  id: string;
  event_id: string;
  status: "pending" | "delivered";
  attempt_count: number;
  payload: RecruitingTransferEvent;
  nil_record_id: string | null;
  authorized_summary: Record<string, unknown> | null;
  last_error: string | null;
};

export async function enqueueRecruitingChange(
  sql: Queryable,
  event: RecruitingTransferEvent,
): Promise<OutboxRow> {
  const parsed = parseRecruitingTransferEvent(event);
  if (!parsed.ok) throw new Error(parsed.error);
  event = parsed.event;
  const inserted = await sql.unsafe<OutboxRow>(
    `INSERT INTO recruiting_transfer_outbox (
       event_id, idempotency_key, athlete_id, change_key, source_revision, payload, status
     ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'pending')
     ON CONFLICT DO NOTHING
     RETURNING id, event_id, status, attempt_count, payload, nil_record_id, authorized_summary, last_error`,
    [
      event.eventId,
      event.idempotencyKey,
      event.houzeAthleteId,
      event.changeKey,
      event.sourceRevision,
      event,
    ],
  );
  if (inserted[0]) return inserted[0];
  const collisions = await sql.unsafe<OutboxRow & { payload_matches: boolean }>(
    `SELECT id, event_id, status, attempt_count, payload, nil_record_id, authorized_summary, last_error,
            payload = $3::jsonb AS payload_matches
     FROM recruiting_transfer_outbox WHERE event_id = $1 OR idempotency_key = $2`,
    [event.eventId, event.idempotencyKey, event],
  );
  if (collisions.length !== 1 || !collisions[0].payload_matches) {
    throw new Error("outbox event or idempotency key conflicts with stored payload");
  }
  return collisions[0];
}

export async function saveRecruitingSnapshot(
  sql: Queryable,
  input: {
    athleteId: string;
    label: string;
    event: RecruitingTransferEvent;
  },
): Promise<{ id: string }> {
  const rows = await sql.unsafe<{ id: string }>(
    `INSERT INTO recruiting_transfer_snapshots (
       athlete_id, snapshot_label, source_revision, outbox_payload
     ) VALUES ($1, $2, $3, $4::jsonb)
     RETURNING id`,
    [input.athleteId, input.label, input.event.sourceRevision, input.event],
  );
  if (!rows[0]) throw new Error("snapshot insert returned no row");
  return rows[0];
}

export async function restoreSnapshotToPending(
  sql: Queryable,
  snapshotId: string,
): Promise<{ eventId: string; restored: boolean }> {
  const snaps = await sql.unsafe<{
    athlete_id: string;
    source_revision: number;
    outbox_payload: RecruitingTransferEvent;
  }>(
    `SELECT athlete_id, source_revision, outbox_payload
     FROM recruiting_transfer_snapshots WHERE id = $1`,
    [snapshotId],
  );
  const snap = snaps[0];
  if (!snap) throw new Error("snapshot not found");
  const event = snap.outbox_payload;
  if (event.houzeAthleteId !== snap.athlete_id || event.sourceRevision !== snap.source_revision) throw new Error("snapshot identity mismatch");
  const existing = await loadOutboxEvent(sql, event.eventId);
  await enqueueRecruitingChange(sql, event);
  return { eventId: event.eventId, restored: !existing };
}

export async function loadOutboxEvent(
  sql: Queryable,
  eventId: string,
): Promise<OutboxRow | null> {
  const rows = await sql.unsafe<OutboxRow>(
    `SELECT id, event_id, status, attempt_count, payload, nil_record_id, authorized_summary, last_error
     FROM recruiting_transfer_outbox WHERE event_id = $1`,
    [eventId],
  );
  return rows[0] ?? null;
}

export async function markDeliveryAttempt(
  sql: Queryable,
  eventId: string,
): Promise<OutboxRow> {
  const rows = await sql.unsafe<OutboxRow>(
    `UPDATE recruiting_transfer_outbox
     SET attempt_count = attempt_count + 1,
         updated_at = now(),
         last_error = NULL
     WHERE event_id = $1 AND status = 'pending'
     RETURNING id, event_id, status, attempt_count, payload, nil_record_id, authorized_summary, last_error`,
    [eventId],
  );
  if (!rows[0]) throw new Error("pending outbox event not found");
  return rows[0];
}

export async function markDelivered(
  sql: Queryable,
  eventId: string,
  ack: BoundRecruitingTransferAck,
): Promise<void> {
  const rows = await sql.unsafe<{ id: string }>(
    `UPDATE recruiting_transfer_outbox
     SET status = 'delivered',
         nil_record_id = $2,
         authorized_summary = $3::jsonb,
         bound_ack = $4::jsonb,
         acknowledged_at = now(),
         updated_at = now(),
         last_error = NULL
     WHERE event_id = $1 AND status = 'pending'
     RETURNING id`,
    [eventId, ack.nilRecordId, ack.authorizedSummary, ack],
  );
  if (!rows[0]) throw new Error("could not mark outbox delivered");
}

export async function markDeliveryError(
  sql: Queryable,
  eventId: string,
  message: string,
): Promise<void> {
  await sql.unsafe(
    `UPDATE recruiting_transfer_outbox
     SET last_error = $2, updated_at = now()
     WHERE event_id = $1 AND status = 'pending'`,
    [eventId, message.slice(0, 300)],
  );
}

export async function listPendingEventIds(sql: Queryable): Promise<string[]> {
  const rows = await sql.unsafe<{ event_id: string }>(
    `SELECT event_id FROM recruiting_transfer_outbox
     WHERE status = 'pending'
     ORDER BY source_revision ASC, created_at ASC`,
  );
  return rows.map((row) => row.event_id);
}
