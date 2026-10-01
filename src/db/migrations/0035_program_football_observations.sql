-- Additive program football observations using football-taxonomy-v1.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- Does not drop recruiting_fitmap_system_evidence or research sources.
-- usage_rating NULL = unknown; 0 = verified essentially absent. NULL is not 0.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_program_football_observations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_profile_id" uuid,
  "organization_id" text,
  "season" text,
  "phase_category" text NOT NULL,
  "taxonomy_key" text NOT NULL,
  "usage_rating" integer,
  "evidence_class" text NOT NULL,
  "confidence" text DEFAULT 'none' NOT NULL,
  "source_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source_title" text,
  "source_url" text,
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_program_football_observations"
    ADD CONSTRAINT "recruiting_program_football_observations_profile_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_program_football_observations"
    ADD CONSTRAINT "recruiting_program_football_obs_usage_chk"
    CHECK ("usage_rating" IS NULL OR ("usage_rating" >= 0 AND "usage_rating" <= 5));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_program_football_observations"
    ADD CONSTRAINT "recruiting_program_football_obs_owner_chk"
    CHECK ("program_profile_id" IS NOT NULL OR "organization_id" IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_program_football_obs_profile_season_key_uidx"
  ON "recruiting_program_football_observations" ("program_profile_id", "season", "taxonomy_key")
  WHERE "program_profile_id" IS NOT NULL;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_program_football_obs_org_season_key_uidx"
  ON "recruiting_program_football_observations" ("organization_id", "season", "taxonomy_key")
  WHERE "program_profile_id" IS NULL AND "organization_id" IS NOT NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_program_football_obs_profile_idx"
  ON "recruiting_program_football_observations" ("program_profile_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_program_football_obs_org_idx"
  ON "recruiting_program_football_observations" ("organization_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_program_football_obs_class_idx"
  ON "recruiting_program_football_observations" ("evidence_class");
