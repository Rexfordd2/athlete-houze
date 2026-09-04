-- Additive FitMap keep/compare/drop decisions on existing board targets.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only. Does not mutate recruiting
-- board packages, invent fit scores, or change engine ranking.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_decisions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "recruiting_session_id" uuid NOT NULL,
  "target_id" text NOT NULL,
  "organization_name" text NOT NULL DEFAULT '',
  "organization_id" text,
  "decision" text NOT NULL,
  "explanation" text NOT NULL DEFAULT '',
  "source_url" text,
  "decided_by_user_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_decisions"
    ADD CONSTRAINT "recruiting_fitmap_decisions_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_decisions_session_target_uidx"
  ON "recruiting_fitmap_decisions" ("recruiting_session_id", "target_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_decisions_session_idx"
  ON "recruiting_fitmap_decisions" ("recruiting_session_id");
