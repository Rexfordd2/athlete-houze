-- Additive Recruiting FitMap foundation (versioned research models).
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- Reuses schools, athletes, recruiting_board_sessions, and engine organization_id.
-- Does not create a second orgs/opportunities/sources table or an aggregate score column.
-- Does not mutate recruiting board packages or engine ranking.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_program_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "school_id" uuid,
  "organization_id" text,
  "sport" text NOT NULL DEFAULT 'football',
  "division" text,
  "conference" text,
  "official_athletics_url" text,
  "official_roster_url" text,
  "official_staff_url" text,
  "ncaa_identifier" text,
  "ipeds_identifier" text,
  "version" integer NOT NULL DEFAULT 1,
  "superseded_at" timestamp with time zone,
  "verification_status" text NOT NULL DEFAULT 'unverified',
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_program_profiles"
    ADD CONSTRAINT "recruiting_fitmap_program_school_fk"
    FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_program_org_sport_version_uidx"
  ON "recruiting_fitmap_program_profiles" ("organization_id", "sport", "version")
  WHERE "organization_id" IS NOT NULL;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_program_school_sport_version_uidx"
  ON "recruiting_fitmap_program_profiles" ("school_id", "sport", "version")
  WHERE "school_id" IS NOT NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_program_org_idx"
  ON "recruiting_fitmap_program_profiles" ("organization_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_program_school_idx"
  ON "recruiting_fitmap_program_profiles" ("school_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_program_seasons" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_profile_id" uuid NOT NULL,
  "season" text NOT NULL,
  "record" text,
  "postseason_result" text,
  "conference_or_division_change" text,
  "championships" text,
  "source_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "verification_status" text NOT NULL DEFAULT 'unverified',
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_program_seasons"
    ADD CONSTRAINT "recruiting_fitmap_program_seasons_profile_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_program_seasons_profile_season_uidx"
  ON "recruiting_fitmap_program_seasons" ("program_profile_id", "season");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_program_seasons_profile_idx"
  ON "recruiting_fitmap_program_seasons" ("program_profile_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_staff_tenures" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_profile_id" uuid NOT NULL,
  "person_identity" text NOT NULL,
  "role" text NOT NULL,
  "position_group" text,
  "started_on" timestamp with time zone,
  "ended_on" timestamp with time zone,
  "prior_stops_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "is_active" boolean NOT NULL DEFAULT true,
  "official_source_url" text,
  "last_verified_at" timestamp with time zone,
  "verification_status" text NOT NULL DEFAULT 'unverified',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_staff_tenures"
    ADD CONSTRAINT "recruiting_fitmap_staff_profile_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_staff_profile_idx"
  ON "recruiting_fitmap_staff_tenures" ("program_profile_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_staff_active_idx"
  ON "recruiting_fitmap_staff_tenures" ("program_profile_id", "is_active");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_system_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_profile_id" uuid NOT NULL,
  "sport" text NOT NULL DEFAULT 'football',
  "season" text,
  "phase_category" text NOT NULL,
  "scheme_tags_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "formation_personnel_tags_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "tempo_usage_notes" text,
  "evidence_class" text NOT NULL,
  "source_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "confidence" text NOT NULL DEFAULT 'none',
  "author_user_id" uuid,
  "reviewer_user_id" uuid,
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_system_evidence"
    ADD CONSTRAINT "recruiting_fitmap_system_profile_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_system_evidence"
    ADD CONSTRAINT "recruiting_fitmap_system_author_fk"
    FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_system_evidence"
    ADD CONSTRAINT "recruiting_fitmap_system_reviewer_fk"
    FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."users"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_system_profile_idx"
  ON "recruiting_fitmap_system_evidence" ("program_profile_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_system_class_idx"
  ON "recruiting_fitmap_system_evidence" ("evidence_class");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_preference_sets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid,
  "recruiting_session_id" uuid,
  "academic_priorities_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "sport_position_priorities_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "geography_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "distance_from_home_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "climate" text,
  "campus_size" text,
  "city_type" text,
  "cost_boundaries_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "faith_culture_preferences_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "playing_time_development_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "intended_majors_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "hard_constraints_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "guardian_approval_state" text NOT NULL DEFAULT 'not_required',
  "version" integer NOT NULL DEFAULT 1,
  "superseded_at" timestamp with time zone,
  "visibility" text NOT NULL DEFAULT 'athlete_and_guardian',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_preference_sets"
    ADD CONSTRAINT "recruiting_fitmap_prefs_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_preference_sets"
    ADD CONSTRAINT "recruiting_fitmap_prefs_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_prefs_athlete_idx"
  ON "recruiting_fitmap_preference_sets" ("athlete_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_prefs_session_idx"
  ON "recruiting_fitmap_preference_sets" ("recruiting_session_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_shortlist_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "recruiting_session_id" uuid NOT NULL,
  "target_id" text NOT NULL,
  "program_profile_id" uuid,
  "athlete_id" uuid,
  "stage" text NOT NULL DEFAULT 'researching',
  "family_notes" text NOT NULL DEFAULT '',
  "visibility" text NOT NULL DEFAULT 'athlete_and_guardian',
  "closed_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_shortlist_entries"
    ADD CONSTRAINT "recruiting_fitmap_shortlist_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_shortlist_entries"
    ADD CONSTRAINT "recruiting_fitmap_shortlist_program_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_shortlist_entries"
    ADD CONSTRAINT "recruiting_fitmap_shortlist_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_shortlist_session_target_uidx"
  ON "recruiting_fitmap_shortlist_entries" ("recruiting_session_id", "target_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_shortlist_session_idx"
  ON "recruiting_fitmap_shortlist_entries" ("recruiting_session_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_shortlist_stage_idx"
  ON "recruiting_fitmap_shortlist_entries" ("stage");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_evaluation_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "recruiting_session_id" uuid,
  "athlete_id" uuid,
  "target_id" text,
  "program_profile_id" uuid,
  "preference_set_id" uuid,
  "contract_version" text NOT NULL,
  "factors_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "generated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "stale_at" timestamp with time zone NOT NULL,
  "visibility" text NOT NULL DEFAULT 'athlete_and_guardian',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_evaluation_snapshots"
    ADD CONSTRAINT "recruiting_fitmap_eval_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_evaluation_snapshots"
    ADD CONSTRAINT "recruiting_fitmap_eval_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_evaluation_snapshots"
    ADD CONSTRAINT "recruiting_fitmap_eval_program_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_evaluation_snapshots"
    ADD CONSTRAINT "recruiting_fitmap_eval_prefs_fk"
    FOREIGN KEY ("preference_set_id") REFERENCES "public"."recruiting_fitmap_preference_sets"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_eval_session_idx"
  ON "recruiting_fitmap_evaluation_snapshots" ("recruiting_session_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_eval_athlete_idx"
  ON "recruiting_fitmap_evaluation_snapshots" ("athlete_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_eval_target_idx"
  ON "recruiting_fitmap_evaluation_snapshots" ("recruiting_session_id", "target_id");
