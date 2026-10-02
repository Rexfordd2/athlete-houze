-- Sprint 4A: idempotency, review audit trail, indexes, and enum constraints

CREATE TYPE "action_category" AS ENUM (
  'training',
  'content',
  'recruiting',
  'opportunity',
  'recovery',
  'parent',
  'admin'
);
--> statement-breakpoint
CREATE TYPE "action_status" AS ENUM (
  'todo',
  'in_progress',
  'submitted',
  'completed',
  'skipped',
  'needs_review'
);
--> statement-breakpoint
CREATE TYPE "action_priority" AS ENUM ('low', 'medium', 'high', 'urgent');
--> statement-breakpoint
CREATE TYPE "approval_status" AS ENUM ('draft', 'needs_review', 'approved', 'rejected');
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
  ELSE COALESCE("action_key", "category")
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

ALTER TABLE "autopilot_actions"
  ALTER COLUMN "category" TYPE "action_category" USING "category"::"action_category";
--> statement-breakpoint
-- Text defaults cannot be cast automatically when the column type becomes an enum.
ALTER TABLE "autopilot_actions" ALTER COLUMN "status" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "autopilot_actions"
  ALTER COLUMN "status" TYPE "action_status" USING "status"::"action_status";
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ALTER COLUMN "status" SET DEFAULT 'todo';
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ALTER COLUMN "priority" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "autopilot_actions"
  ALTER COLUMN "priority" TYPE "action_priority" USING "priority"::"action_priority";
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ALTER COLUMN "priority" SET DEFAULT 'medium';
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ALTER COLUMN "approval_status" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "autopilot_actions"
  ALTER COLUMN "approval_status" TYPE "approval_status" USING "approval_status"::"approval_status";
--> statement-breakpoint
ALTER TABLE "autopilot_actions" ALTER COLUMN "approval_status" SET DEFAULT 'draft';
--> statement-breakpoint

ALTER TABLE "agent_runs" ALTER COLUMN "approval_status" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "agent_runs"
  ALTER COLUMN "approval_status" TYPE "approval_status" USING "approval_status"::"approval_status";
--> statement-breakpoint
ALTER TABLE "agent_runs" ALTER COLUMN "approval_status" SET DEFAULT 'draft';
--> statement-breakpoint
ALTER TABLE "autopilot_plans" ALTER COLUMN "approval_status" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "autopilot_plans"
  ALTER COLUMN "approval_status" TYPE "approval_status" USING "approval_status"::"approval_status";
--> statement-breakpoint
ALTER TABLE "autopilot_plans" ALTER COLUMN "approval_status" SET DEFAULT 'draft';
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
