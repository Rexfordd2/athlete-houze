-- Additive FitMap Family Decision Center workspace.
-- Preview-safe: CREATE TABLE IF NOT EXISTS only.
-- Stores family notes and checklists as JSON. Does not add a score column.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "recruiting_fitmap_family_workspaces" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "recruiting_session_id" uuid NOT NULL,
  "target_id" text NOT NULL,
  "workspace_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_fitmap_family_workspaces"
    ADD CONSTRAINT "recruiting_fitmap_family_session_fk"
    FOREIGN KEY ("recruiting_session_id") REFERENCES "public"."recruiting_board_sessions"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "recruiting_fitmap_family_session_target_uidx"
  ON "recruiting_fitmap_family_workspaces" ("recruiting_session_id", "target_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_fitmap_family_session_idx"
  ON "recruiting_fitmap_family_workspaces" ("recruiting_session_id");
