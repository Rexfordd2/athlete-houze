-- Additive authenticated profile persistence + durable policy consent.
-- Does not rewrite historical migrations. Does not enable production by itself.
-- Operator must set non-placeholder LEGAL_* vars after counsel-approved documents.

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "active_athlete_id" uuid;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "users"
    ADD CONSTRAINT "users_active_athlete_id_athletes_id_fk"
    FOREIGN KEY ("active_athlete_id") REFERENCES "public"."athletes"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

ALTER TABLE "consent_records" ADD COLUMN IF NOT EXISTS "user_id" uuid;--> statement-breakpoint
ALTER TABLE "consent_records" ADD COLUMN IF NOT EXISTS "terms_version" text;--> statement-breakpoint
ALTER TABLE "consent_records" ADD COLUMN IF NOT EXISTS "document_type" text;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "consent_records"
    ADD CONSTRAINT "consent_records_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "consent_records_user_id_idx" ON "consent_records" ("user_id");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "consent_records_user_document_version_unique"
  ON "consent_records" ("user_id", "document_type", "policy_version")
  WHERE "user_id" IS NOT NULL AND "document_type" IS NOT NULL;--> statement-breakpoint

ALTER TYPE "public"."consent_source" ADD VALUE IF NOT EXISTS 'participant_setup';
