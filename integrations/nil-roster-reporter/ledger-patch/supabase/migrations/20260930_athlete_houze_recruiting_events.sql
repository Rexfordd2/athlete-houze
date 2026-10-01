-- NIL Roster inbox for Athlete Houze recruiting changes.
-- This is not Athlete Houze drizzle migration 0039_recruiting_transfer_outbox.
-- Apply only on the isolated development database nil_roster_transfer_dev.
-- Production Supabase is not a target of this candidate.
-- CREATE TABLE / INDEX IF NOT EXISTS only. Tables already present are left in place.

CREATE TABLE IF NOT EXISTS athlete_houze_recruiting_inbox (
  id uuid PRIMARY KEY,
  event_id text NOT NULL,
  idempotency_key text NOT NULL,
  houze_athlete_id uuid NOT NULL,
  external_athlete_id text NOT NULL,
  change_key text NOT NULL,
  source_revision integer NOT NULL,
  payload jsonb NOT NULL,
  authorized_summary jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS athlete_houze_recruiting_inbox_event_uidx
  ON athlete_houze_recruiting_inbox (event_id);

CREATE UNIQUE INDEX IF NOT EXISTS athlete_houze_recruiting_inbox_idempotency_uidx
  ON athlete_houze_recruiting_inbox (idempotency_key);

CREATE TABLE IF NOT EXISTS athlete_houze_recruiting_current (
  houze_athlete_id uuid NOT NULL,
  change_key text NOT NULL,
  event_id text NOT NULL,
  source_revision integer NOT NULL,
  nil_record_id uuid NOT NULL,
  authorized_summary jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (houze_athlete_id, change_key)
);

CREATE OR REPLACE FUNCTION commit_athlete_houze_recruiting_event(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  nil_id uuid := gen_random_uuid();
  summary jsonb;
  inserted_id uuid;
  current_row athlete_houze_recruiting_current%ROWTYPE;
  prior athlete_houze_recruiting_inbox%ROWTYPE;
BEGIN
  summary := jsonb_build_object(
    'changeKey', event->>'changeKey',
    'sourceRevision', (event->>'sourceRevision')::int,
    'kind', 'shortlist_decision',
    'decision', event->'recruitingChange'->>'decision',
    'programKey', event->'recruitingChange'->>'programKey',
    'programName', event->'recruitingChange'->>'programName',
    'headline', 'Shortlist decision recorded for ' || (event->'recruitingChange'->>'programName'),
    'nilRecordId', nil_id::text
  );

  INSERT INTO athlete_houze_recruiting_inbox (
    id, event_id, idempotency_key, houze_athlete_id, external_athlete_id,
    change_key, source_revision, payload, authorized_summary
  ) VALUES (
    nil_id,
    event->>'eventId',
    event->>'idempotencyKey',
    (event->>'houzeAthleteId')::uuid,
    event->>'externalAthleteId',
    event->>'changeKey',
    (event->>'sourceRevision')::int,
    event,
    summary
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO inserted_id;

  IF inserted_id IS NULL THEN
    SELECT * INTO current_row
    FROM athlete_houze_recruiting_current
    WHERE houze_athlete_id = (event->>'houzeAthleteId')::uuid
      AND change_key = event->>'changeKey';
    IF FOUND THEN
      RETURN jsonb_build_object(
        'acknowledged', true,
        'duplicate', true,
        'stale', current_row.source_revision <> (event->>'sourceRevision')::int,
        'nilRecordId', current_row.nil_record_id,
        'appliedRevision', current_row.source_revision,
        'authorizedSummary', current_row.authorized_summary
      );
    END IF;

    SELECT * INTO prior
    FROM athlete_houze_recruiting_inbox
    WHERE event_id = event->>'eventId'
       OR idempotency_key = event->>'idempotencyKey'
    LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'duplicate conflict did not resolve to a stored event';
    END IF;
    RETURN jsonb_build_object(
      'acknowledged', true,
      'duplicate', true,
      'stale', prior.source_revision <> (event->>'sourceRevision')::int,
      'nilRecordId', prior.id,
      'appliedRevision', prior.source_revision,
      'authorizedSummary', prior.authorized_summary
    );
  END IF;

  INSERT INTO athlete_houze_recruiting_current (
    houze_athlete_id, change_key, event_id, source_revision, nil_record_id,
    authorized_summary, updated_at
  ) VALUES (
    (event->>'houzeAthleteId')::uuid,
    event->>'changeKey',
    event->>'eventId',
    (event->>'sourceRevision')::int,
    nil_id,
    summary,
    now()
  )
  ON CONFLICT (houze_athlete_id, change_key) DO UPDATE
  SET event_id = EXCLUDED.event_id,
      source_revision = EXCLUDED.source_revision,
      nil_record_id = EXCLUDED.nil_record_id,
      authorized_summary = EXCLUDED.authorized_summary,
      updated_at = now()
  WHERE athlete_houze_recruiting_current.source_revision < EXCLUDED.source_revision;

  SELECT * INTO current_row
  FROM athlete_houze_recruiting_current
  WHERE houze_athlete_id = (event->>'houzeAthleteId')::uuid
    AND change_key = event->>'changeKey';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'current recruiting row missing after commit';
  END IF;

  RETURN jsonb_build_object(
    'acknowledged', true,
    'duplicate', false,
    'stale', current_row.source_revision <> (event->>'sourceRevision')::int,
    'nilRecordId', current_row.nil_record_id,
    'appliedRevision', current_row.source_revision,
    'authorizedSummary', current_row.authorized_summary
  );
END;
$$;
