-- Recruiting Board Builder: durable session storage

CREATE TYPE "public"."recruiting_board_source_type" AS ENUM('dev_seed', 'local_engine', 'external_engine');
--> statement-breakpoint
CREATE TABLE "recruiting_board_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"athlete_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"error_public" text,
	"error_internal" text,
	"intake_snapshot_json" jsonb NOT NULL,
	"package_summary_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"output_counts_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_type" "recruiting_board_source_type" DEFAULT 'local_engine' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recruiting_board_targets" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"rank" integer NOT NULL,
	"board_type" text NOT NULL,
	"organization_name" text NOT NULL,
	"level" text DEFAULT '' NOT NULL,
	"region" text DEFAULT '' NOT NULL,
	"state" text,
	"source_url" text NOT NULL,
	"fit_reason" text DEFAULT '' NOT NULL,
	"warning_flags_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"source_opened_at" timestamp with time zone,
	"source_confirmed_at" timestamp with time zone,
	"do_not_use_at" timestamp with time zone,
	"raw_safe_json" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recruiting_board_drafts" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"target_id" text,
	"draft_type" text DEFAULT 'outreach' NOT NULL,
	"draft_text_safe" text NOT NULL,
	"edited_text_safe" text,
	"personalization_checklist_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"copy_unlocked" boolean DEFAULT false NOT NULL,
	"copied_at" timestamp with time zone,
	"warning_flags_json" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recruiting_board_proof_gaps" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"gap_type" text DEFAULT 'missing_proof' NOT NULL,
	"title" text NOT NULL,
	"why_it_matters" text NOT NULL,
	"how_to_fix" text NOT NULL,
	"priority" text DEFAULT 'Medium' NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "recruiting_board_weekly_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"step_key" text NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'not_started' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recruiting_board_verification_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"target_id" text NOT NULL,
	"event_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata_json" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recruiting_board_coach_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"target_id" text,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text
);
--> statement-breakpoint
ALTER TABLE "recruiting_board_targets" ADD CONSTRAINT "recruiting_board_targets_session_id_recruiting_board_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."recruiting_board_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recruiting_board_drafts" ADD CONSTRAINT "recruiting_board_drafts_session_id_recruiting_board_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."recruiting_board_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recruiting_board_proof_gaps" ADD CONSTRAINT "recruiting_board_proof_gaps_session_id_recruiting_board_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."recruiting_board_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recruiting_board_weekly_tasks" ADD CONSTRAINT "recruiting_board_weekly_tasks_session_id_recruiting_board_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."recruiting_board_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recruiting_board_verification_events" ADD CONSTRAINT "recruiting_board_verification_events_session_id_recruiting_board_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."recruiting_board_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recruiting_board_coach_notes" ADD CONSTRAINT "recruiting_board_coach_notes_session_id_recruiting_board_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."recruiting_board_sessions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "recruiting_board_sessions_athlete_id_idx" ON "recruiting_board_sessions" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_sessions_status_idx" ON "recruiting_board_sessions" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "recruiting_board_sessions_created_at_idx" ON "recruiting_board_sessions" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "recruiting_board_sessions_updated_at_idx" ON "recruiting_board_sessions" USING btree ("updated_at");
--> statement-breakpoint
CREATE INDEX "recruiting_board_sessions_source_type_idx" ON "recruiting_board_sessions" USING btree ("source_type");
--> statement-breakpoint
CREATE INDEX "recruiting_board_targets_session_id_idx" ON "recruiting_board_targets" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_targets_session_rank_idx" ON "recruiting_board_targets" USING btree ("session_id","rank");
--> statement-breakpoint
CREATE INDEX "recruiting_board_targets_status_idx" ON "recruiting_board_targets" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "recruiting_board_drafts_session_id_idx" ON "recruiting_board_drafts" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_proof_gaps_session_id_idx" ON "recruiting_board_proof_gaps" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_weekly_tasks_session_id_idx" ON "recruiting_board_weekly_tasks" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_weekly_tasks_step_key_idx" ON "recruiting_board_weekly_tasks" USING btree ("session_id","step_key");
--> statement-breakpoint
CREATE INDEX "recruiting_board_verification_events_session_id_idx" ON "recruiting_board_verification_events" USING btree ("session_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_verification_events_target_id_idx" ON "recruiting_board_verification_events" USING btree ("session_id","target_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_coach_notes_session_id_idx" ON "recruiting_board_coach_notes" USING btree ("session_id");
