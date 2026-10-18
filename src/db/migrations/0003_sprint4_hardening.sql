-- Sprint 4A: idempotency, review audit trail, indexes, and enum constraints

-- Types are created only when missing so a database that already applied
-- this migration can re-read the repaired file without failing.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'action_category') THEN
    CREATE TYPE "action_category" AS ENUM (
      'training',
      'content',
      'recruiting',
      'opportunity',
      'recovery',
      'parent',
      'admin'
    );
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'action_status') THEN
    CREATE TYPE "action_status" AS ENUM (
      'todo',
      'in_progress',
      'submitted',
      'completed',
      'skipped',
      'needs_review'
    );
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'action_priority') THEN
    CREATE TYPE "action_priority" AS ENUM ('low', 'medium', 'high', 'urgent');
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_status') THEN
    CREATE TYPE "approval_status" AS ENUM ('draft', 'needs_review', 'approved', 'rejected');
  END IF;
END $$;
--> statement-breakpoint

ALTER TABLE "autopilot_actions" ADD COLUMN IF NOT EXISTS "action_key" text;
--> statement-breakpoint
UPDATE "autopilot_actions"
SET "action_key" = CASE "category"
  WHEN 'training' THEN 'training-primary'
  WHEN 'content' THEN 'content-capture'
  WHEN 'recruiting' THEN 'recruiting-outreach'
  WHEN 'opportunity' THEN 'opportunity-unlock'
  WHEN 'recovery' THEN 'recovery-support'
  WHEN 'parent' THEN 'parent-review'
  ELSE COALESCE("action_key", "category"::text)
END
WHERE "action_key" IS NULL OR "action_key" IN ('training', 'content', 'recruiting', 'opportunity', 'recovery', 'parent');
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ALTER COLUMN "action_key" SET NOT NULL;
--> statement-breakpoint

ALTER TABLE "autopilot_actions" ADD COLUMN IF NOT EXISTS "review_reason" text;
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ADD COLUMN IF NOT EXISTS "reviewed_by" text;
--> statement-breakpoint

-- Drop text defaults before the enum cast. Postgres cannot cast a text
-- default onto an enum automatically. Columns that are already enums are
-- left untouched, including their existing defaults.
DO $$
DECLARE
  spec record;
BEGIN
  FOR spec IN
    SELECT *
    FROM (VALUES
      ('autopilot_actions', 'category', 'action_category', NULL),
      ('autopilot_actions', 'status', 'action_status', 'todo'),
      ('autopilot_actions', 'priority', 'action_priority', 'medium'),
      ('autopilot_actions', 'approval_status', 'approval_status', 'draft'),
      ('agent_runs', 'approval_status', 'approval_status', 'draft'),
      ('autopilot_plans', 'approval_status', 'approval_status', 'draft')
    ) AS conversion(table_name, column_name, type_name, default_value)
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = spec.table_name
        AND column_name = spec.column_name
        AND data_type = 'text'
    ) THEN
      EXECUTE format(
        'ALTER TABLE %I ALTER COLUMN %I DROP DEFAULT',
        spec.table_name,
        spec.column_name
      );
      EXECUTE format(
        'ALTER TABLE %I ALTER COLUMN %I TYPE %I USING %I::text::%I',
        spec.table_name,
        spec.column_name,
        spec.type_name,
        spec.column_name,
        spec.type_name
      );
      IF spec.default_value IS NOT NULL THEN
        EXECUTE format(
          'ALTER TABLE %I ALTER COLUMN %I SET DEFAULT %L::%I',
          spec.table_name,
          spec.column_name,
          spec.default_value,
          spec.type_name
        );
      END IF;
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "autopilot_actions_plan_action_key_unique"
  ON "autopilot_actions" ("plan_id", "action_key")
  WHERE "plan_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "autopilot_plans_athlete_plan_date_unique"
  ON "autopilot_plans" ("athlete_id", "plan_date");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "autopilot_actions_athlete_id_idx"
  ON "autopilot_actions" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_actions_plan_id_idx"
  ON "autopilot_actions" ("plan_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_actions_agent_run_id_idx"
  ON "autopilot_actions" ("agent_run_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_actions_status_idx"
  ON "autopilot_actions" ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_actions_approval_status_idx"
  ON "autopilot_actions" ("approval_status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_actions_category_idx"
  ON "autopilot_actions" ("category");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_actions_created_at_idx"
  ON "autopilot_actions" ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_actions_athlete_status_due_date_idx"
  ON "autopilot_actions" ("athlete_id", "status", "due_date");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "autopilot_plans_athlete_id_idx"
  ON "autopilot_plans" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_plans_plan_date_idx"
  ON "autopilot_plans" ("plan_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_plans_approval_status_idx"
  ON "autopilot_plans" ("approval_status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "autopilot_plans_athlete_plan_date_idx"
  ON "autopilot_plans" ("athlete_id", "plan_date");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "agent_runs_athlete_id_idx"
  ON "agent_runs" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_runs_agent_id_idx"
  ON "agent_runs" ("agent_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_runs_approval_status_idx"
  ON "agent_runs" ("approval_status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_runs_created_at_idx"
  ON "agent_runs" ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_runs_athlete_approval_created_idx"
  ON "agent_runs" ("athlete_id", "approval_status", "created_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "athlete_graph_snapshots_athlete_id_idx"
  ON "athlete_graph_snapshots" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_graph_snapshots_created_at_idx"
  ON "athlete_graph_snapshots" ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_graph_snapshots_athlete_created_idx"
  ON "athlete_graph_snapshots" ("athlete_id", "created_at");
--> statement-breakpoint

ALTER TABLE "alumni_impact_credits" ADD COLUMN IF NOT EXISTS "unlock_key" text;
--> statement-breakpoint
ALTER TABLE "alumni_impact_credits" ADD COLUMN IF NOT EXISTS "source_action_id" uuid;
--> statement-breakpoint
ALTER TABLE "alumni_impact_credits" ADD COLUMN IF NOT EXISTS "source_plan_id" uuid;
--> statement-breakpoint
ALTER TABLE "alumni_impact_credits" ADD COLUMN IF NOT EXISTS "metadata" jsonb DEFAULT '{}'::jsonb;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "alumni_impact_credits_athlete_unlock_key_unique"
  ON "alumni_impact_credits" ("athlete_id", "unlock_key")
  WHERE "unlock_key" IS NOT NULL;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "review_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" uuid NOT NULL,
  "athlete_id" uuid REFERENCES "athletes"("id"),
  "reviewer_id" text,
  "reviewer_label" text,
  "event_type" text NOT NULL,
  "reason" text,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_events_entity_idx"
  ON "review_events" ("entity_type", "entity_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_events_athlete_id_idx"
  ON "review_events" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_events_event_type_idx"
  ON "review_events" ("event_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_events_created_at_idx"
  ON "review_events" ("created_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "athlete_profiles_athlete_id_idx"
  ON "athlete_profiles" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "training_sessions_athlete_id_idx"
  ON "training_sessions" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_assets_athlete_id_idx"
  ON "content_assets" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "coach_outreach_athlete_id_idx"
  ON "coach_outreach" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "recruiting_targets_athlete_id_idx"
  ON "recruiting_targets" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "social_posts_athlete_id_idx"
  ON "social_posts" ("athlete_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaigns_athlete_id_idx"
  ON "campaigns" ("athlete_id");
