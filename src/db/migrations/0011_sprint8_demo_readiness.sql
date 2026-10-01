-- Sprint 8: Demo Readiness + Founder Sales Walkthrough

CREATE TYPE "public"."demo_audience" AS ENUM('parent', 'athlete', 'coach', 'school', 'sponsor', 'investor', 'operator', 'general');
--> statement-breakpoint
CREATE TYPE "public"."demo_session_status" AS ENUM('draft', 'ready', 'in_progress', 'completed', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."demo_walkthrough_step_status" AS ENUM('not_started', 'ready', 'checked', 'needs_attention', 'skipped');
--> statement-breakpoint
CREATE TYPE "public"."demo_readiness_check_category" AS ENUM('data', 'route', 'privacy', 'mutation_guard', 'proof', 'copy', 'integration', 'regression');
--> statement-breakpoint
CREATE TYPE "public"."demo_readiness_check_status" AS ENUM('pass', 'fail', 'warning', 'not_run');
--> statement-breakpoint
CREATE TYPE "public"."demo_feedback_sentiment" AS ENUM('positive', 'neutral', 'concern', 'objection', 'feature_request');
--> statement-breakpoint
CREATE TABLE "demo_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_key" text NOT NULL,
	"title" text NOT NULL,
	"audience" "demo_audience" DEFAULT 'general' NOT NULL,
	"status" "demo_session_status" DEFAULT 'draft' NOT NULL,
	"demo_athlete_id" uuid,
	"active_step_key" text,
	"readiness_score" integer DEFAULT 0 NOT NULL,
	"readiness_breakdown" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_sessions_session_key_unique" UNIQUE("session_key")
);
--> statement-breakpoint
CREATE TABLE "demo_walkthrough_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"step_key" text NOT NULL,
	"step_order" integer NOT NULL,
	"title" text NOT NULL,
	"route_path" text NOT NULL,
	"audience_pitch" text,
	"operator_notes" text,
	"expected_state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "demo_walkthrough_step_status" DEFAULT 'not_started' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "demo_readiness_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid,
	"check_key" text NOT NULL,
	"category" "demo_readiness_check_category" NOT NULL,
	"title" text NOT NULL,
	"status" "demo_readiness_check_status" DEFAULT 'not_run' NOT NULL,
	"details" text,
	"route_path" text,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "demo_feedback_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid,
	"audience" "demo_audience" DEFAULT 'general' NOT NULL,
	"sentiment" "demo_feedback_sentiment" DEFAULT 'neutral' NOT NULL,
	"note" text NOT NULL,
	"follow_up_needed" boolean DEFAULT false NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "demo_walkthrough_steps" ADD CONSTRAINT "demo_walkthrough_steps_session_id_demo_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."demo_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "demo_readiness_checks" ADD CONSTRAINT "demo_readiness_checks_session_id_demo_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."demo_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "demo_feedback_notes" ADD CONSTRAINT "demo_feedback_notes_session_id_demo_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."demo_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "demo_sessions_session_key_idx" ON "demo_sessions" USING btree ("session_key");
--> statement-breakpoint
CREATE INDEX "demo_sessions_audience_idx" ON "demo_sessions" USING btree ("audience");
--> statement-breakpoint
CREATE INDEX "demo_sessions_status_idx" ON "demo_sessions" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "demo_sessions_demo_athlete_id_idx" ON "demo_sessions" USING btree ("demo_athlete_id");
--> statement-breakpoint
CREATE INDEX "demo_sessions_created_at_idx" ON "demo_sessions" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "demo_walkthrough_steps_session_step_key_unique" ON "demo_walkthrough_steps" USING btree ("session_id","step_key");
--> statement-breakpoint
CREATE UNIQUE INDEX "demo_walkthrough_steps_session_step_order_unique" ON "demo_walkthrough_steps" USING btree ("session_id","step_order");
--> statement-breakpoint
CREATE INDEX "demo_walkthrough_steps_session_id_idx" ON "demo_walkthrough_steps" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "demo_walkthrough_steps_status_idx" ON "demo_walkthrough_steps" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "demo_walkthrough_steps_step_order_idx" ON "demo_walkthrough_steps" USING btree ("step_order");
--> statement-breakpoint
CREATE UNIQUE INDEX "demo_readiness_checks_session_check_key_unique" ON "demo_readiness_checks" USING btree ("session_id","check_key");
--> statement-breakpoint
CREATE INDEX "demo_readiness_checks_session_id_idx" ON "demo_readiness_checks" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "demo_readiness_checks_category_idx" ON "demo_readiness_checks" USING btree ("category");
--> statement-breakpoint
CREATE INDEX "demo_readiness_checks_status_idx" ON "demo_readiness_checks" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "demo_readiness_checks_created_at_idx" ON "demo_readiness_checks" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "demo_feedback_notes_session_id_idx" ON "demo_feedback_notes" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "demo_feedback_notes_audience_idx" ON "demo_feedback_notes" USING btree ("audience");
--> statement-breakpoint
CREATE INDEX "demo_feedback_notes_sentiment_idx" ON "demo_feedback_notes" USING btree ("sentiment");
--> statement-breakpoint
CREATE INDEX "demo_feedback_notes_follow_up_needed_idx" ON "demo_feedback_notes" USING btree ("follow_up_needed");
--> statement-breakpoint
CREATE INDEX "demo_feedback_notes_created_at_idx" ON "demo_feedback_notes" USING btree ("created_at");
