-- Sprint 3: agent provider fields + autopilot_actions table

ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "provider_name" text;
ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "model_name" text;
ALTER TABLE "agent_runs" ADD COLUMN IF NOT EXISTS "input_context_summary" text;

CREATE TABLE IF NOT EXISTS "autopilot_actions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL REFERENCES "athletes"("id"),
  "plan_id" uuid REFERENCES "autopilot_plans"("id"),
  "agent_run_id" uuid REFERENCES "agent_runs"("id"),
  "category" text NOT NULL,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "why_it_matters" text NOT NULL,
  "instructions" text NOT NULL,
  "expected_outcome" text NOT NULL,
  "due_date" timestamp with time zone,
  "status" text DEFAULT 'todo' NOT NULL,
  "priority" text DEFAULT 'medium' NOT NULL,
  "human_review_required" boolean DEFAULT false NOT NULL,
  "approval_status" text DEFAULT 'draft' NOT NULL,
  "completed_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
