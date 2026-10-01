-- Additive recruiting-transfer outbox for Athlete Houze -> NIL Roster.
-- Development application is scripts/dev-apply-migration-0039.ts.
-- CREATE TABLE / INDEX IF NOT EXISTS only. No production cutover.

CREATE TABLE IF NOT EXISTS "recruiting_transfer_outbox" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_id" text NOT NULL,
  "idempotency_key" text NOT NULL,
  "athlete_id" uuid NOT NULL,
  "change_key" text NOT NULL,
  "source_revision" integer NOT NULL,
  "payload" jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "attempt_count" integer NOT NULL DEFAULT 0,
  "last_error" text,
  "nil_record_id" text,
  "authorized_summary" jsonb,
  "acknowledged_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_transfer_outbox"
    ADD CONSTRAINT "recruiting_transfer_outbox_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_transfer_outbox"
    ADD CONSTRAINT "recruiting_transfer_outbox_status_chk"
    CHECK ("status" IN ('pending', 'delivered'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_transfer_outbox_event_id_uidx"
  ON "recruiting_transfer_outbox" ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_transfer_outbox_idempotency_uidx"
  ON "recruiting_transfer_outbox" ("idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_transfer_outbox_pending_idx"
  ON "recruiting_transfer_outbox" ("athlete_id", "status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_transfer_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "snapshot_label" text NOT NULL,
  "source_revision" integer NOT NULL,
  "outbox_payload" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_transfer_snapshots"
    ADD CONSTRAINT "recruiting_transfer_snapshots_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_transfer_snapshots_athlete_idx"
  ON "recruiting_transfer_snapshots" ("athlete_id", "created_at");
