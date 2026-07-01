-- Sprint 2: human review fields for agent runs and autopilot plans
ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "human_review_required" boolean DEFAULT false NOT NULL;
ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "review_reason" text;
ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;
ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "reviewed_by" text;
ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "approval_status" text DEFAULT 'draft' NOT NULL;

ALTER TABLE "autopilot_plans" ADD COLUMN IF NOT EXISTS "human_review_required" boolean DEFAULT false NOT NULL;
ALTER TABLE "autopilot_plans" ADD COLUMN IF NOT EXISTS "review_reason" text;
ALTER TABLE "autopilot_plans" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;
ALTER TABLE "autopilot_plans" ADD COLUMN IF NOT EXISTS "reviewed_by" text;
ALTER TABLE "autopilot_plans" ADD COLUMN IF NOT EXISTS "approval_status" text DEFAULT 'draft' NOT NULL;
