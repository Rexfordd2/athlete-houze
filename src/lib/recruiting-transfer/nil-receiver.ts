/**
 * NIL Roster recruiting-event commit.
 *
 * One inbox row per event id. The current projection moves forward only when
 * the incoming sourceRevision is greater. A replay of an older revision leaves
 * the current row untouched. A retry of the same event id inserts nothing.
 */
import { randomUUID } from "node:crypto";
import type {
  AuthorizedRecruitingSummary,
  RecruitingTransferAck,
  RecruitingTransferEvent,
} from "./contract";

export const NIL_CURRENT_STALE_GUARD =
  "athlete_houze_recruiting_current.source_revision < EXCLUDED.source_revision";

export type Queryable = {
  unsafe<T extends Record<string, unknown>>(
    query: string,
    parameters?: unknown[],
  ): Promise<T[]>;
};

export type BeginClient = {
  begin<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
};

type InboxRow = {
  id: string;
  event_id: string;
  source_revision: number;
  authorized_summary: AuthorizedRecruitingSummary;
};

type CurrentRow = {
  event_id: string;
  source_revision: number;
  nil_record_id: string;
  authorized_summary: AuthorizedRecruitingSummary;
  updated_at: Date | string;
};

function summaryFromEvent(
  event: RecruitingTransferEvent,
  nilRecordId: string,
): AuthorizedRecruitingSummary {
  return {
    changeKey: event.changeKey,
    sourceRevision: event.sourceRevision,
    kind: "shortlist_decision",
    decision: event.recruitingChange.decision,
    programKey: event.recruitingChange.programKey,
    programName: event.recruitingChange.programName,
    headline: `Shortlist decision recorded for ${event.recruitingChange.programName}`,
    nilRecordId,
  };
}

function ackFromCurrent(
  event: RecruitingTransferEvent,
  current: CurrentRow,
  duplicate: boolean,
): RecruitingTransferAck {
  return {
    acknowledged: true,
    duplicate,
    stale: current.source_revision !== event.sourceRevision,
    nilRecordId: current.nil_record_id,
    appliedRevision: current.source_revision,
    authorizedSummary: current.authorized_summary,
  };
}

export async function commitRecruitingEvent(
  client: BeginClient,
  event: RecruitingTransferEvent,
): Promise<RecruitingTransferAck> {
  return client.begin(async (tx) => {
    const nilRecordId = randomUUID();
    const summary = summaryFromEvent(event, nilRecordId);
    const inserted = await tx.unsafe<InboxRow>(
      `INSERT INTO athlete_houze_recruiting_inbox (
         id, event_id, idempotency_key, houze_athlete_id, external_athlete_id,
         change_key, source_revision, payload, authorized_summary
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb
       )
       ON CONFLICT DO NOTHING
       RETURNING id, event_id, source_revision, authorized_summary`,
      [
        nilRecordId,
        event.eventId,
        event.idempotencyKey,
        event.houzeAthleteId,
        event.externalAthleteId,
        event.changeKey,
        event.sourceRevision,
        event,
        summary,
      ],
    );

    if (!inserted[0]) {
      const current = await tx.unsafe<CurrentRow>(
        `SELECT event_id, source_revision, nil_record_id, authorized_summary, updated_at
         FROM athlete_houze_recruiting_current
         WHERE houze_athlete_id = $1 AND change_key = $2`,
        [event.houzeAthleteId, event.changeKey],
      );
      if (current[0]) return ackFromCurrent(event, current[0], true);
      const prior = await tx.unsafe<InboxRow>(
        `SELECT id, event_id, source_revision, authorized_summary
         FROM athlete_houze_recruiting_inbox
         WHERE event_id = $1 OR idempotency_key = $2
         LIMIT 1`,
        [event.eventId, event.idempotencyKey],
      );
      if (!prior[0]) {
        throw new Error("duplicate conflict did not resolve to a stored event");
      }
      return {
        acknowledged: true,
        duplicate: true,
        stale: prior[0].source_revision !== event.sourceRevision,
        nilRecordId: prior[0].id,
        appliedRevision: prior[0].source_revision,
        authorizedSummary: prior[0].authorized_summary,
      };
    }

    await tx.unsafe(
      `INSERT INTO athlete_houze_recruiting_current (
         houze_athlete_id, change_key, event_id, source_revision, nil_record_id,
         authorized_summary, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, now())
       ON CONFLICT (houze_athlete_id, change_key) DO UPDATE
       SET event_id = EXCLUDED.event_id,
           source_revision = EXCLUDED.source_revision,
           nil_record_id = EXCLUDED.nil_record_id,
           authorized_summary = EXCLUDED.authorized_summary,
           updated_at = now()
       WHERE ${NIL_CURRENT_STALE_GUARD}`,
      [
        event.houzeAthleteId,
        event.changeKey,
        event.eventId,
        event.sourceRevision,
        nilRecordId,
        summary,
      ],
    );

    const current = await tx.unsafe<CurrentRow>(
      `SELECT event_id, source_revision, nil_record_id, authorized_summary, updated_at
       FROM athlete_houze_recruiting_current
       WHERE houze_athlete_id = $1 AND change_key = $2`,
      [event.houzeAthleteId, event.changeKey],
    );
    if (!current[0]) throw new Error("current recruiting row missing after commit");
    return ackFromCurrent(event, current[0], false);
  });
}
