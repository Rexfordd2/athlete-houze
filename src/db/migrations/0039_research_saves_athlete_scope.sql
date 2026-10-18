-- Athlete scope for FitMap research saves and verification requests.
-- Additive and compatible with deployed code that still writes owner_subject
-- rows: athlete_id is nullable, existing rows are not updated, and no
-- backfill assigns a legacy null row to an athlete.
-- Sibling athletes who share an account can save the same institution.

ALTER TABLE "college_universe_research_saves"
  ADD COLUMN IF NOT EXISTS "athlete_id" uuid;--> statement-breakpoint

ALTER TABLE "college_universe_verification_requests"
  ADD COLUMN IF NOT EXISTS "athlete_id" uuid;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_research_saves"
    ADD CONSTRAINT "college_universe_research_saves_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_verification_requests"
    ADD CONSTRAINT "college_universe_verification_requests_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DROP INDEX IF EXISTS "college_universe_research_saves_owner_inst_uidx";--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_research_saves_athlete_inst_uidx"
  ON "college_universe_research_saves" ("athlete_id", "institution_public_key", "list_kind")
  WHERE "athlete_id" IS NOT NULL;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_research_saves_legacy_owner_inst_uidx"
  ON "college_universe_research_saves" ("owner_subject", "institution_public_key", "list_kind")
  WHERE "athlete_id" IS NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_research_saves_athlete_idx"
  ON "college_universe_research_saves" ("athlete_id");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_verification_athlete_open_uidx"
  ON "college_universe_verification_requests" ("athlete_id", "institution_public_key")
  WHERE "athlete_id" IS NOT NULL AND "status" = 'open';--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_verification_legacy_open_uidx"
  ON "college_universe_verification_requests" ("owner_subject", "institution_public_key")
  WHERE "athlete_id" IS NULL AND "status" = 'open';--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_verification_requests_athlete_idx"
  ON "college_universe_verification_requests" ("athlete_id");
