-- Additive position opportunity evidence and recruiting momentum events.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- Opportunity status and momentum level are derived — not writable score columns.
-- Roster count alone is never stored as a positional need.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_position_opportunity_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid,
  "recruiting_session_id" uuid,
  "organization_id" text NOT NULL,
  "organization_name" text NOT NULL DEFAULT '',
  "evidence_kind" text NOT NULL,
  "detail" text NOT NULL DEFAULT '',
  "source_title" text,
  "source_url" text,
  "verified" boolean DEFAULT false NOT NULL,
  "last_verified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_position_opportunity_evidence"
    ADD CONSTRAINT "recruiting_position_opportunity_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_position_opportunity_evidence"
    ADD CONSTRAINT "recruiting_position_opportunity_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_position_opportunity_evidence"
    ADD CONSTRAINT "recruiting_position_opportunity_owner_chk"
    CHECK ("athlete_id" IS NOT NULL OR "recruiting_session_id" IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_position_opportunity_owner_idx"
  ON "recruiting_position_opportunity_evidence" ("athlete_id", "organization_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_position_opportunity_session_idx"
  ON "recruiting_position_opportunity_evidence" ("recruiting_session_id", "organization_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "recruiting_momentum_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid,
  "recruiting_session_id" uuid,
  "organization_id" text NOT NULL,
  "organization_name" text NOT NULL DEFAULT '',
  "event_type" text NOT NULL,
  "occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
  "detail" text NOT NULL DEFAULT '',
  "source_title" text,
  "source_url" text,
  "verified" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_momentum_events"
    ADD CONSTRAINT "recruiting_momentum_events_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_momentum_events"
    ADD CONSTRAINT "recruiting_momentum_events_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_momentum_events"
    ADD CONSTRAINT "recruiting_momentum_events_owner_chk"
    CHECK ("athlete_id" IS NOT NULL OR "recruiting_session_id" IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_momentum_events_owner_idx"
  ON "recruiting_momentum_events" ("athlete_id", "organization_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_momentum_events_session_idx"
  ON "recruiting_momentum_events" ("recruiting_session_id", "organization_id");
