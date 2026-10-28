-- Partner consent grants.
-- Additive. Existing NIL Roster and Vanta identities are unchanged.
-- This file is not applied to hosted QA or Production by this change.
--
-- Rollback: src/db/rollbacks/0043_partner_consent_grants.rollback.sql

CREATE TABLE IF NOT EXISTS "partner_consent_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "source_app" text NOT NULL,
  "version" integer NOT NULL,
  "status" text NOT NULL,
  "evidence_categories" jsonb NOT NULL,
  "purpose" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "historical_backfill" boolean DEFAULT false NOT NULL,
  "consented_at" timestamptz NOT NULL,
  "revoked_at" timestamptz,
  "created_by_user_id" uuid,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "partner_consent_grants_status_check"
    CHECK ("status" IN ('active', 'revoked')),
  CONSTRAINT "partner_consent_grants_version_check"
    CHECK ("version" >= 1)
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "partner_consent_grants"
    ADD CONSTRAINT "partner_consent_grants_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "partner_consent_grants"
    ADD CONSTRAINT "partner_consent_grants_user_fk"
    FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "partner_consent_grants_athlete_source_version_uidx"
  ON "partner_consent_grants" ("athlete_id", "source_app", "version");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "partner_consent_grants_one_active_uidx"
  ON "partner_consent_grants" ("athlete_id", "source_app")
  WHERE "status" = 'active';--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "partner_consent_grants_current_idx"
  ON "partner_consent_grants" ("athlete_id", "source_app", "version" DESC);
