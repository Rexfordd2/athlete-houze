-- Sprint 5: Athlete Passport + Momentum Proof layer

CREATE TYPE "public"."passport_status" AS ENUM('draft', 'pending_review', 'published', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."passport_visibility" AS ENUM('internal', 'private_share', 'public_demo');
--> statement-breakpoint
CREATE TYPE "public"."proof_type" AS ENUM('performance', 'training', 'content', 'recruiting', 'opportunity', 'recovery', 'review', 'alumni_impact');
--> statement-breakpoint
CREATE TYPE "public"."share_link_audience" AS ENUM('parent', 'coach', 'recruiter', 'sponsor', 'operator', 'demo');
--> statement-breakpoint
CREATE TYPE "public"."share_link_status" AS ENUM('active', 'revoked', 'expired');
--> statement-breakpoint
CREATE TYPE "public"."assessment_report_status" AS ENUM('draft', 'pending_review', 'approved', 'archived');
--> statement-breakpoint
CREATE TABLE "athlete_passports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"status" "passport_status" NOT NULL DEFAULT 'draft',
	"visibility" "passport_visibility" NOT NULL DEFAULT 'internal',
	"slug" text,
	"display_name" text NOT NULL,
	"headline" text,
	"sport" text,
	"primary_position" text,
	"secondary_positions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"graduation_year" text,
	"school_name" text,
	"location" text,
	"height" text,
	"weight" text,
	"bio" text,
	"athlete_story" text,
	"strengths" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"development_focus" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"brand_lane" text,
	"recruiting_fit_summary" text,
	"sponsor_fit_summary" text,
	"proof_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"readiness_score" integer DEFAULT 0 NOT NULL,
	"readiness_breakdown" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"media_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"human_review_required" boolean DEFAULT true NOT NULL,
	"approval_status" "approval_status" DEFAULT 'draft' NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passport_proof_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"passport_id" uuid,
	"proof_key" text NOT NULL,
	"proof_type" "proof_type" NOT NULL,
	"source_type" text,
	"source_id" text,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"metric_label" text,
	"metric_value" text,
	"evidence_url" text,
	"confidence_score" integer,
	"visibility" "passport_visibility" NOT NULL DEFAULT 'internal',
	"approval_status" "approval_status" DEFAULT 'draft' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passport_share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"passport_id" uuid NOT NULL,
	"share_token" text NOT NULL,
	"audience" "share_link_audience" NOT NULL DEFAULT 'demo',
	"status" "share_link_status" NOT NULL DEFAULT 'active',
	"title" text,
	"expires_at" timestamp with time zone,
	"access_count" integer DEFAULT 0 NOT NULL,
	"last_accessed_at" timestamp with time zone,
	"created_by_label" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_assessment_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"passport_id" uuid,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"assessment_date" date,
	"performance_metrics" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"movement_summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"growth_plan" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"coach_notes" text,
	"parent_summary" text,
	"status" "assessment_report_status" NOT NULL DEFAULT 'draft',
	"approval_status" "approval_status" DEFAULT 'draft' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "athlete_passports" ADD CONSTRAINT "athlete_passports_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "passport_proof_cards" ADD CONSTRAINT "passport_proof_cards_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "passport_proof_cards" ADD CONSTRAINT "passport_proof_cards_passport_id_athlete_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."athlete_passports"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "passport_share_links" ADD CONSTRAINT "passport_share_links_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "passport_share_links" ADD CONSTRAINT "passport_share_links_passport_id_athlete_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."athlete_passports"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_assessment_reports" ADD CONSTRAINT "athlete_assessment_reports_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_assessment_reports" ADD CONSTRAINT "athlete_assessment_reports_passport_id_athlete_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."athlete_passports"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "athlete_passports_athlete_id_unique" ON "athlete_passports" USING btree ("athlete_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "athlete_passports_slug_unique" ON "athlete_passports" USING btree ("slug");
--> statement-breakpoint
CREATE INDEX "athlete_passports_status_idx" ON "athlete_passports" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "athlete_passports_approval_status_idx" ON "athlete_passports" USING btree ("approval_status");
--> statement-breakpoint
CREATE INDEX "athlete_passports_created_at_idx" ON "athlete_passports" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "passport_proof_cards_athlete_proof_key_unique" ON "passport_proof_cards" USING btree ("athlete_id", "proof_key");
--> statement-breakpoint
CREATE INDEX "passport_proof_cards_athlete_id_idx" ON "passport_proof_cards" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "passport_proof_cards_passport_id_idx" ON "passport_proof_cards" USING btree ("passport_id");
--> statement-breakpoint
CREATE INDEX "passport_proof_cards_proof_type_idx" ON "passport_proof_cards" USING btree ("proof_type");
--> statement-breakpoint
CREATE INDEX "passport_proof_cards_approval_status_idx" ON "passport_proof_cards" USING btree ("approval_status");
--> statement-breakpoint
CREATE INDEX "passport_proof_cards_created_at_idx" ON "passport_proof_cards" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "passport_share_links_share_token_unique" ON "passport_share_links" USING btree ("share_token");
--> statement-breakpoint
CREATE INDEX "passport_share_links_athlete_id_idx" ON "passport_share_links" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "passport_share_links_passport_id_idx" ON "passport_share_links" USING btree ("passport_id");
--> statement-breakpoint
CREATE INDEX "passport_share_links_status_idx" ON "passport_share_links" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "passport_share_links_audience_idx" ON "passport_share_links" USING btree ("audience");
--> statement-breakpoint
CREATE INDEX "passport_share_links_created_at_idx" ON "passport_share_links" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "athlete_assessment_reports_athlete_id_idx" ON "athlete_assessment_reports" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "athlete_assessment_reports_passport_id_idx" ON "athlete_assessment_reports" USING btree ("passport_id");
--> statement-breakpoint
CREATE INDEX "athlete_assessment_reports_status_idx" ON "athlete_assessment_reports" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "athlete_assessment_reports_approval_status_idx" ON "athlete_assessment_reports" USING btree ("approval_status");
--> statement-breakpoint
CREATE INDEX "athlete_assessment_reports_created_at_idx" ON "athlete_assessment_reports" USING btree ("created_at");
