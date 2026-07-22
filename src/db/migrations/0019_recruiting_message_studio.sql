-- Additive Recruiting Message Studio tables.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only. Does not mutate recruiting_board_drafts
-- or historical engine packages. Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" text NOT NULL,
  "recruiting_session_id" uuid NOT NULL,
  "target_id" text NOT NULL,
  "source_outreach_draft_id" text,
  "organization_id" text,
  "organization_name" text NOT NULL,
  "subject" text NOT NULL DEFAULT '',
  "body" text NOT NULL DEFAULT '',
  "greeting" text NOT NULL DEFAULT '',
  "closing" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'not_started',
  "destination_type" text NOT NULL DEFAULT 'none',
  "destination_reference" text,
  "current_version" integer NOT NULL DEFAULT 1,
  "version_token" text NOT NULL,
  "checklist_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "composer_sections_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "outcome_notes" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_edited_by_user_id" text,
  "copied_at" timestamp with time zone,
  "manually_sent_at" timestamp with time zone,
  "follow_up_due_at" timestamp with time zone,
  "parent_review_required" boolean DEFAULT false NOT NULL,
  "parent_review_status" text NOT NULL DEFAULT 'not_required',
  "athlete_approved_at" timestamp with time zone,
  "archived_at" timestamp with time zone,
  "is_practice_draft" boolean DEFAULT false NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_messages"
    ADD CONSTRAINT "recruiting_messages_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_messages_session_idx"
  ON "recruiting_messages" ("recruiting_session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_messages_athlete_idx"
  ON "recruiting_messages" ("athlete_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_messages_target_idx"
  ON "recruiting_messages" ("recruiting_session_id", "target_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_messages_status_idx"
  ON "recruiting_messages" ("status");--> statement-breakpoint

-- One active workspace per target within a session
CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_messages_session_target_active_unique"
  ON "recruiting_messages" ("recruiting_session_id", "target_id")
  WHERE "archived_at" IS NULL;--> statement-breakpoint

-- Idempotent import from an engine outreach draft
CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_messages_source_draft_active_unique"
  ON "recruiting_messages" ("recruiting_session_id", "source_outreach_draft_id")
  WHERE "source_outreach_draft_id" IS NOT NULL AND "archived_at" IS NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_message_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL,
  "version_number" integer NOT NULL,
  "subject" text NOT NULL DEFAULT '',
  "body" text NOT NULL DEFAULT '',
  "greeting" text NOT NULL DEFAULT '',
  "closing" text NOT NULL DEFAULT '',
  "change_source" text NOT NULL,
  "ai_operation" text,
  "created_by_user_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "safety_result_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "athlete_fact_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "target_fact_ids_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "composer_sections_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "accepted" boolean DEFAULT true NOT NULL,
  "audit_only" boolean DEFAULT false NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_message_versions"
    ADD CONSTRAINT "recruiting_message_versions_message_fk"
    FOREIGN KEY ("message_id") REFERENCES "public"."recruiting_messages"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_message_versions_message_idx"
  ON "recruiting_message_versions" ("message_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_message_versions_message_number_unique"
  ON "recruiting_message_versions" ("message_id", "version_number");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_message_ai_audits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL,
  "athlete_id" text NOT NULL,
  "session_id" uuid NOT NULL,
  "operation" text NOT NULL,
  "provider" text NOT NULL,
  "model" text,
  "success" boolean NOT NULL,
  "latency_ms" integer,
  "token_usage_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "safety_outcome" text NOT NULL DEFAULT 'unknown',
  "idempotency_key" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "error_public" text
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_message_ai_audits"
    ADD CONSTRAINT "recruiting_message_ai_audits_message_fk"
    FOREIGN KEY ("message_id") REFERENCES "public"."recruiting_messages"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_message_ai_audits_message_idx"
  ON "recruiting_message_ai_audits" ("message_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_message_ai_audits_athlete_hour_idx"
  ON "recruiting_message_ai_audits" ("athlete_id", "created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_message_ai_audits_idempotency_unique"
  ON "recruiting_message_ai_audits" ("message_id", "idempotency_key")
  WHERE "idempotency_key" IS NOT NULL;
