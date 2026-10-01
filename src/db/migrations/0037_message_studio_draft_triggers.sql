-- Additive Message Studio draft-trigger suggestions.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- Does not replace recruiting_messages, versions, or AI audits.
-- Athlete Houze never sends recruiting messages. Suggestions are copy-only.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_message_draft_triggers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" text NOT NULL,
  "recruiting_session_id" uuid NOT NULL,
  "organization_id" text NOT NULL,
  "organization_name" text NOT NULL DEFAULT '',
  "trigger_type" text NOT NULL,
  "trigger_family" text NOT NULL,
  "trigger_date" timestamp with time zone NOT NULL,
  "fingerprint" text NOT NULL,
  "why_this_draft_exists" text NOT NULL,
  "supporting_claims_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "draft_text" text NOT NULL DEFAULT '',
  "claims_ledger_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'suggested',
  "research_only" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "dismissed_at" timestamp with time zone,
  "copied_at" timestamp with time zone,
  "superseded_at" timestamp with time zone
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_message_draft_triggers"
    ADD CONSTRAINT "recruiting_message_draft_triggers_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_message_draft_triggers_session_idx"
  ON "recruiting_message_draft_triggers" ("recruiting_session_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_message_draft_triggers_athlete_idx"
  ON "recruiting_message_draft_triggers" ("athlete_id", "organization_id");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_message_draft_triggers_active_fingerprint_uidx"
  ON "recruiting_message_draft_triggers" ("athlete_id", "fingerprint")
  WHERE "status" IN ('suggested', 'editing', 'ready_to_copy');
