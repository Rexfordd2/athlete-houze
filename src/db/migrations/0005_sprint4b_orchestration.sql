-- Sprint 4B: Orchestration layer tables

CREATE TYPE "public"."orchestration_run_type" AS ENUM('daily', 'weekly', 'manual', 'event_triggered');
--> statement-breakpoint
CREATE TYPE "public"."orchestration_run_status" AS ENUM('pending', 'running', 'completed', 'failed', 'needs_review');
--> statement-breakpoint
CREATE TYPE "public"."notification_audience" AS ENUM('athlete', 'parent', 'operator', 'coach', 'sponsor');
--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('in_app', 'email_stub', 'sms_stub');
--> statement-breakpoint
CREATE TYPE "public"."notification_draft_status" AS ENUM('draft', 'approved', 'archived');
--> statement-breakpoint
CREATE TABLE "orchestration_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"run_type" "orchestration_run_type" NOT NULL,
	"status" "orchestration_run_status" NOT NULL DEFAULT 'pending',
	"trigger_source" text,
	"summary" text,
	"gm_recommendation" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"specialist_outputs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"selected_priorities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_action_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"human_review_required" boolean DEFAULT true NOT NULL,
	"approval_status" "approval_status" DEFAULT 'draft' NOT NULL,
	"error_message" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weekly_autopilot_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"orchestration_run_id" uuid,
	"week_start" date NOT NULL,
	"week_end" date NOT NULL,
	"headline" text NOT NULL,
	"summary" text NOT NULL,
	"performance_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"content_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"recruiting_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"opportunity_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"parent_summary" text NOT NULL,
	"operator_notes" text NOT NULL,
	"risks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"wins" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"next_week_priorities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"recommended_actions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"human_review_required" boolean DEFAULT true NOT NULL,
	"approval_status" "approval_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"orchestration_run_id" uuid,
	"review_id" uuid,
	"audience" "notification_audience" NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"status" "notification_draft_status" DEFAULT 'draft' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "orchestration_runs" ADD CONSTRAINT "orchestration_runs_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "weekly_autopilot_reviews" ADD CONSTRAINT "weekly_autopilot_reviews_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "weekly_autopilot_reviews" ADD CONSTRAINT "weekly_autopilot_reviews_orchestration_run_id_orchestration_runs_id_fk" FOREIGN KEY ("orchestration_run_id") REFERENCES "public"."orchestration_runs"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "notification_drafts" ADD CONSTRAINT "notification_drafts_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "notification_drafts" ADD CONSTRAINT "notification_drafts_orchestration_run_id_orchestration_runs_id_fk" FOREIGN KEY ("orchestration_run_id") REFERENCES "public"."orchestration_runs"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "notification_drafts" ADD CONSTRAINT "notification_drafts_review_id_weekly_autopilot_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."weekly_autopilot_reviews"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "orchestration_runs_athlete_id_idx" ON "orchestration_runs" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "orchestration_runs_run_type_idx" ON "orchestration_runs" USING btree ("run_type");
--> statement-breakpoint
CREATE INDEX "orchestration_runs_status_idx" ON "orchestration_runs" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "orchestration_runs_approval_status_idx" ON "orchestration_runs" USING btree ("approval_status");
--> statement-breakpoint
CREATE INDEX "orchestration_runs_created_at_idx" ON "orchestration_runs" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_autopilot_reviews_athlete_week_start_unique" ON "weekly_autopilot_reviews" USING btree ("athlete_id", "week_start");
--> statement-breakpoint
CREATE INDEX "weekly_autopilot_reviews_athlete_id_idx" ON "weekly_autopilot_reviews" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "weekly_autopilot_reviews_week_start_idx" ON "weekly_autopilot_reviews" USING btree ("week_start");
--> statement-breakpoint
CREATE INDEX "weekly_autopilot_reviews_approval_status_idx" ON "weekly_autopilot_reviews" USING btree ("approval_status");
--> statement-breakpoint
CREATE INDEX "weekly_autopilot_reviews_created_at_idx" ON "weekly_autopilot_reviews" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "notification_drafts_athlete_id_idx" ON "notification_drafts" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "notification_drafts_audience_idx" ON "notification_drafts" USING btree ("audience");
--> statement-breakpoint
CREATE INDEX "notification_drafts_status_idx" ON "notification_drafts" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "notification_drafts_created_at_idx" ON "notification_drafts" USING btree ("created_at");
