-- Additive source-connect consent columns and pairing-code table.
-- Preview-safe: ADD COLUMN IF NOT EXISTS + CREATE TABLE IF NOT EXISTS only.
-- Shared by NIL Roster (this prompt) and later GameSpeed enrollment.
-- Does not drop identity mappings, app_reports, or graph evidence.

ALTER TABLE "athlete_external_identities"
  ADD COLUMN IF NOT EXISTS "consented_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "athlete_external_identities"
  ADD COLUMN IF NOT EXISTS "backfill_consented_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "athlete_external_identities"
  ADD COLUMN IF NOT EXISTS "disconnected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "athlete_external_identities"
  ADD COLUMN IF NOT EXISTS "last_sync_at" timestamp with time zone;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "athlete_source_connect_intents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "source_app" text NOT NULL,
  "code_hash" text NOT NULL,
  "created_by_user_id" uuid,
  "expires_at" timestamp with time zone NOT NULL,
  "consumed_at" timestamp with time zone,
  "consumed_by_external_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_source_connect_intents"
    ADD CONSTRAINT "athlete_source_connect_intents_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_source_connect_intents"
    ADD CONSTRAINT "athlete_source_connect_intents_user_fk"
    FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_source_connect_intents_code_hash_uidx"
  ON "athlete_source_connect_intents" ("code_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_source_connect_intents_athlete_idx"
  ON "athlete_source_connect_intents" ("athlete_id", "source_app");
