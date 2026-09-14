-- Additive Football Identity profile (experience / responsibility usage).
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- 0 = unknown. Unknown is never treated as verified absence or a scouting grade.
-- Does not mutate FitMap preference sets, board packages, or engine ranking.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_football_identity_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid,
  "recruiting_session_id" uuid,
  "primary_position" text,
  "secondary_positions_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "include_special_teams" boolean DEFAULT false NOT NULL,
  "taxonomy_version" text DEFAULT 'football-taxonomy-v1' NOT NULL,
  "profile_version" text DEFAULT 'football-identity-v1' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "superseded_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_football_identity_profiles"
    ADD CONSTRAINT "recruiting_football_identity_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_football_identity_profiles"
    ADD CONSTRAINT "recruiting_football_identity_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_football_identity_profiles"
    ADD CONSTRAINT "recruiting_football_identity_owner_chk"
    CHECK ("athlete_id" IS NOT NULL OR "recruiting_session_id" IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_football_identity_athlete_current_uidx"
  ON "recruiting_football_identity_profiles" ("athlete_id")
  WHERE "athlete_id" IS NOT NULL AND "superseded_at" IS NULL;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_football_identity_session_current_uidx"
  ON "recruiting_football_identity_profiles" ("recruiting_session_id")
  WHERE "athlete_id" IS NULL AND "recruiting_session_id" IS NOT NULL AND "superseded_at" IS NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_football_identity_athlete_idx"
  ON "recruiting_football_identity_profiles" ("athlete_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_football_identity_session_idx"
  ON "recruiting_football_identity_profiles" ("recruiting_session_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_football_identity_ratings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "profile_id" uuid NOT NULL,
  "taxonomy_key" text NOT NULL,
  "rating" integer NOT NULL,
  "evidence_state" text DEFAULT 'self_declared' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_football_identity_ratings"
    ADD CONSTRAINT "recruiting_football_identity_ratings_profile_fk"
    FOREIGN KEY ("profile_id") REFERENCES "public"."recruiting_football_identity_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_football_identity_ratings"
    ADD CONSTRAINT "recruiting_football_identity_rating_chk"
    CHECK ("rating" >= 0 AND "rating" <= 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_football_identity_ratings_profile_key_uidx"
  ON "recruiting_football_identity_ratings" ("profile_id", "taxonomy_key");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_football_identity_ratings_profile_idx"
  ON "recruiting_football_identity_ratings" ("profile_id");
