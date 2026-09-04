-- Additive U.S. college / collegiate-athletics universe.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- Does not replace schools, FitMap research profiles, or the public football registry.
-- Country-aware (default US). Sport-generic athletic programs.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "college_universe_institutions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_key" text NOT NULL,
  "ipeds_unitid" text,
  "scorecard_id" text,
  "opeid" text,
  "federal_school_code" text,
  "official_name" text NOT NULL,
  "normalized_name" text NOT NULL,
  "institution_type" text,
  "ownership_control" text,
  "degree_levels_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "accreditation_status" text,
  "city" text,
  "state" text,
  "zip_code" text,
  "country" text NOT NULL DEFAULT 'US',
  "latitude" double precision,
  "longitude" double precision,
  "official_website" text,
  "admissions_url" text,
  "financial_aid_url" text,
  "academic_program_url" text,
  "institution_status" text NOT NULL DEFAULT 'current',
  "student_population" integer,
  "campus_environment" text,
  "predominant_degree" text,
  "avg_net_price" integer,
  "completion_rate" double precision,
  "retention_rate" double precision,
  "intended_majors_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "legacy_school_id" uuid,
  "is_published" boolean NOT NULL DEFAULT true,
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_institutions"
    ADD CONSTRAINT "college_universe_institutions_legacy_school_fk"
    FOREIGN KEY ("legacy_school_id") REFERENCES "public"."schools"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_institutions_public_key_uidx"
  ON "college_universe_institutions" ("public_key");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_institutions_ipeds_uidx"
  ON "college_universe_institutions" ("ipeds_unitid")
  WHERE "ipeds_unitid" IS NOT NULL;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_institutions_scorecard_uidx"
  ON "college_universe_institutions" ("scorecard_id")
  WHERE "scorecard_id" IS NOT NULL;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_institutions_opeid_uidx"
  ON "college_universe_institutions" ("opeid")
  WHERE "opeid" IS NOT NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_institutions_name_idx"
  ON "college_universe_institutions" ("normalized_name");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_institutions_state_idx"
  ON "college_universe_institutions" ("state");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_institutions_status_idx"
  ON "college_universe_institutions" ("institution_status");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_institutions_country_idx"
  ON "college_universe_institutions" ("country");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_campuses" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "institution_id" uuid NOT NULL,
  "campus_name" text NOT NULL,
  "campus_kind" text NOT NULL DEFAULT 'main',
  "city" text,
  "state" text,
  "country" text NOT NULL DEFAULT 'US',
  "latitude" double precision,
  "longitude" double precision,
  "source" text NOT NULL,
  "campus_status" text NOT NULL DEFAULT 'current',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_campuses"
    ADD CONSTRAINT "college_universe_campuses_institution_fk"
    FOREIGN KEY ("institution_id") REFERENCES "public"."college_universe_institutions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_campuses_institution_idx"
  ON "college_universe_campuses" ("institution_id");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_campuses_inst_name_uidx"
  ON "college_universe_campuses" ("institution_id", "campus_name");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_aliases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "institution_id" uuid NOT NULL,
  "alias" text NOT NULL,
  "normalized_alias" text NOT NULL,
  "alias_kind" text NOT NULL DEFAULT 'common_name',
  "reviewed" boolean NOT NULL DEFAULT false,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_aliases"
    ADD CONSTRAINT "college_universe_aliases_institution_fk"
    FOREIGN KEY ("institution_id") REFERENCES "public"."college_universe_institutions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_aliases_inst_alias_uidx"
  ON "college_universe_aliases" ("institution_id", "normalized_alias");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_aliases_normalized_idx"
  ON "college_universe_aliases" ("normalized_alias");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_memberships" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "institution_id" uuid NOT NULL,
  "governing_body" text NOT NULL,
  "division" text,
  "subdivision" text,
  "conference" text,
  "membership_status" text NOT NULL DEFAULT 'active',
  "provisional_or_reclassifying" boolean NOT NULL DEFAULT false,
  "effective_start" text,
  "effective_end" text,
  "source" text NOT NULL,
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_memberships"
    ADD CONSTRAINT "college_universe_memberships_institution_fk"
    FOREIGN KEY ("institution_id") REFERENCES "public"."college_universe_institutions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_memberships_institution_idx"
  ON "college_universe_memberships" ("institution_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_memberships_body_idx"
  ON "college_universe_memberships" ("governing_body");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_memberships_inst_body_div_uidx"
  ON "college_universe_memberships" ("institution_id", "governing_body", "division", "membership_status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_athletic_programs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "public_key" text NOT NULL,
  "institution_id" uuid NOT NULL,
  "sport" text NOT NULL DEFAULT 'football',
  "gender_category" text NOT NULL DEFAULT 'men',
  "designation" text NOT NULL DEFAULT 'varsity',
  "governing_body" text NOT NULL,
  "division" text,
  "subdivision" text,
  "conference" text,
  "program_status" text NOT NULL DEFAULT 'active',
  "announced_start_season" text,
  "last_competition_season" text,
  "official_athletics_url" text,
  "sport_page_url" text,
  "staff_page_url" text,
  "roster_page_url" text,
  "schedule_page_url" text,
  "recruiting_questionnaire_url" text,
  "verification_status" text NOT NULL DEFAULT 'unverified',
  "is_published" boolean NOT NULL DEFAULT true,
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_athletic_programs"
    ADD CONSTRAINT "college_universe_programs_institution_fk"
    FOREIGN KEY ("institution_id") REFERENCES "public"."college_universe_institutions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_programs_public_key_uidx"
  ON "college_universe_athletic_programs" ("public_key");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_programs_inst_sport_gender_uidx"
  ON "college_universe_athletic_programs" ("institution_id", "sport", "gender_category", "designation");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_sport_idx"
  ON "college_universe_athletic_programs" ("sport", "program_status");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_body_idx"
  ON "college_universe_athletic_programs" ("governing_body");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_program_seasons" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_id" uuid NOT NULL,
  "season" text NOT NULL,
  "active_that_season" boolean NOT NULL DEFAULT true,
  "division" text,
  "conference" text,
  "head_coach" text,
  "schedule_status" text,
  "roster_status" text,
  "competition_record" text,
  "source" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_program_seasons"
    ADD CONSTRAINT "college_universe_program_seasons_program_fk"
    FOREIGN KEY ("program_id") REFERENCES "public"."college_universe_athletic_programs"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_program_seasons_program_season_uidx"
  ON "college_universe_program_seasons" ("program_id", "season");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_program_seasons_program_idx"
  ON "college_universe_program_seasons" ("program_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_import_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" text NOT NULL,
  "source_version" text NOT NULL,
  "status" text NOT NULL DEFAULT 'queued',
  "dry_run" boolean NOT NULL DEFAULT false,
  "cursor_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "summary_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_import_jobs_provider_idx"
  ON "college_universe_import_jobs" ("provider", "status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_import_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "page_token" text NOT NULL,
  "payload_json" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_import_snapshots"
    ADD CONSTRAINT "college_universe_snapshots_job_fk"
    FOREIGN KEY ("job_id") REFERENCES "public"."college_universe_import_jobs"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_snapshots_job_page_uidx"
  ON "college_universe_import_snapshots" ("job_id", "page_token");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_snapshots_provider_idx"
  ON "college_universe_import_snapshots" ("provider");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_source_facts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "institution_id" uuid,
  "program_id" uuid,
  "provider" text NOT NULL,
  "source_url" text NOT NULL,
  "source_title" text NOT NULL,
  "retrieved_at" timestamp with time zone NOT NULL,
  "applicable_data_year" text,
  "applicable_season" text,
  "effective_date" text,
  "confidence" text NOT NULL DEFAULT 'medium',
  "review_status" text NOT NULL DEFAULT 'pending',
  "stale_at" timestamp with time zone,
  "ingestion_job_id" uuid,
  "fact_kind" text NOT NULL,
  "fact_key" text NOT NULL,
  "fact_value_json" jsonb NOT NULL,
  "correction_of_fact_id" uuid,
  "idempotency_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_source_facts"
    ADD CONSTRAINT "college_universe_source_facts_institution_fk"
    FOREIGN KEY ("institution_id") REFERENCES "public"."college_universe_institutions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_source_facts"
    ADD CONSTRAINT "college_universe_source_facts_program_fk"
    FOREIGN KEY ("program_id") REFERENCES "public"."college_universe_athletic_programs"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_source_facts_idempotency_uidx"
  ON "college_universe_source_facts" ("idempotency_key");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_source_facts_institution_idx"
  ON "college_universe_source_facts" ("institution_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_source_facts_program_idx"
  ON "college_universe_source_facts" ("program_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_source_facts_provider_idx"
  ON "college_universe_source_facts" ("provider");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_reconciliation_exceptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "exception_kind" text NOT NULL,
  "title" text NOT NULL,
  "detail" text NOT NULL DEFAULT '',
  "provider" text,
  "source_url" text,
  "institution_id" uuid,
  "program_id" uuid,
  "payload_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "status" text NOT NULL DEFAULT 'open',
  "ingestion_job_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_reconciliation_exceptions"
    ADD CONSTRAINT "college_universe_exceptions_institution_fk"
    FOREIGN KEY ("institution_id") REFERENCES "public"."college_universe_institutions"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "college_universe_reconciliation_exceptions"
    ADD CONSTRAINT "college_universe_exceptions_program_fk"
    FOREIGN KEY ("program_id") REFERENCES "public"."college_universe_athletic_programs"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_exceptions_status_idx"
  ON "college_universe_reconciliation_exceptions" ("status");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_exceptions_kind_idx"
  ON "college_universe_reconciliation_exceptions" ("exception_kind");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_research_saves" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "owner_subject" text NOT NULL,
  "institution_public_key" text NOT NULL,
  "list_kind" text NOT NULL DEFAULT 'research',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_research_saves_owner_inst_uidx"
  ON "college_universe_research_saves" ("owner_subject", "institution_public_key", "list_kind");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_research_saves_owner_idx"
  ON "college_universe_research_saves" ("owner_subject");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_verification_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "owner_subject" text NOT NULL,
  "institution_public_key" text NOT NULL,
  "detail" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'open',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_verification_requests_owner_idx"
  ON "college_universe_verification_requests" ("owner_subject");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_verification_requests_status_idx"
  ON "college_universe_verification_requests" ("status");
