-- Additive FitMap research/provenance layer.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- Stores provider sources, facts, staff-change events, and a verification queue.
-- Does not scrape page bodies, invent coach/roster/cost facts, or add a score column.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_research_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_profile_id" uuid,
  "provider" text NOT NULL,
  "source_url" text NOT NULL,
  "source_title" text NOT NULL,
  "retrieved_at" timestamp with time zone NOT NULL,
  "data_year" text,
  "applicable_season" text,
  "evidence_class" text NOT NULL,
  "confidence" text NOT NULL DEFAULT 'none',
  "reviewer_user_id" uuid,
  "reviewer_label" text,
  "stale_at" timestamp with time zone,
  "recheck_after" timestamp with time zone,
  "review_status" text NOT NULL DEFAULT 'pending',
  "idempotency_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_research_sources"
    ADD CONSTRAINT "recruiting_fitmap_research_sources_program_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_research_sources"
    ADD CONSTRAINT "recruiting_fitmap_research_sources_reviewer_fk"
    FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."users"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_research_sources_idempotency_uidx"
  ON "recruiting_fitmap_research_sources" ("idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_research_sources_program_idx"
  ON "recruiting_fitmap_research_sources" ("program_profile_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_research_sources_provider_idx"
  ON "recruiting_fitmap_research_sources" ("provider");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_research_sources_status_idx"
  ON "recruiting_fitmap_research_sources" ("review_status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_research_facts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" uuid NOT NULL,
  "program_profile_id" uuid,
  "fact_kind" text NOT NULL,
  "fact_key" text NOT NULL,
  "fact_value_json" jsonb NOT NULL,
  "review_status" text NOT NULL DEFAULT 'pending',
  "superseded_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_research_facts"
    ADD CONSTRAINT "recruiting_fitmap_research_facts_source_fk"
    FOREIGN KEY ("source_id") REFERENCES "public"."recruiting_fitmap_research_sources"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_research_facts"
    ADD CONSTRAINT "recruiting_fitmap_research_facts_program_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_research_facts_source_key_uidx"
  ON "recruiting_fitmap_research_facts" ("source_id", "fact_kind", "fact_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_research_facts_program_kind_idx"
  ON "recruiting_fitmap_research_facts" ("program_profile_id", "fact_kind", "fact_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_research_facts_status_idx"
  ON "recruiting_fitmap_research_facts" ("review_status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_staff_change_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_profile_id" uuid NOT NULL,
  "staff_tenure_id" uuid,
  "source_id" uuid,
  "change_kind" text NOT NULL,
  "person_identity" text NOT NULL,
  "role" text NOT NULL,
  "position_group" text,
  "effective_on" timestamp with time zone,
  "alert_message" text NOT NULL DEFAULT '',
  "review_status" text NOT NULL DEFAULT 'pending',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_staff_change_events"
    ADD CONSTRAINT "recruiting_fitmap_staff_events_program_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_staff_change_events"
    ADD CONSTRAINT "recruiting_fitmap_staff_events_tenure_fk"
    FOREIGN KEY ("staff_tenure_id") REFERENCES "public"."recruiting_fitmap_staff_tenures"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_staff_change_events"
    ADD CONSTRAINT "recruiting_fitmap_staff_events_source_fk"
    FOREIGN KEY ("source_id") REFERENCES "public"."recruiting_fitmap_research_sources"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_staff_events_program_idx"
  ON "recruiting_fitmap_staff_change_events" ("program_profile_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_staff_events_kind_idx"
  ON "recruiting_fitmap_staff_change_events" ("change_kind");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_verification_queue" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "program_profile_id" uuid,
  "queue_kind" text NOT NULL,
  "title" text NOT NULL,
  "detail" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'open',
  "related_source_id" uuid,
  "related_fact_id" uuid,
  "related_event_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_verification_queue"
    ADD CONSTRAINT "recruiting_fitmap_queue_program_fk"
    FOREIGN KEY ("program_profile_id") REFERENCES "public"."recruiting_fitmap_program_profiles"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_verification_queue"
    ADD CONSTRAINT "recruiting_fitmap_queue_source_fk"
    FOREIGN KEY ("related_source_id") REFERENCES "public"."recruiting_fitmap_research_sources"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_verification_queue"
    ADD CONSTRAINT "recruiting_fitmap_queue_fact_fk"
    FOREIGN KEY ("related_fact_id") REFERENCES "public"."recruiting_fitmap_research_facts"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_verification_queue"
    ADD CONSTRAINT "recruiting_fitmap_queue_event_fk"
    FOREIGN KEY ("related_event_id") REFERENCES "public"."recruiting_fitmap_staff_change_events"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_verification_queue_status_idx"
  ON "recruiting_fitmap_verification_queue" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_verification_queue_program_idx"
  ON "recruiting_fitmap_verification_queue" ("program_profile_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_fitmap_verification_queue_kind_idx"
  ON "recruiting_fitmap_verification_queue" ("queue_kind");
