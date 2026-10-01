-- Sprint 6: Pilot Proof + Revenue Wedge layer

CREATE TYPE "public"."pilot_cohort_status" AS ENUM('draft', 'active', 'completed', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."pilot_cohort_athlete_status" AS ENUM('invited', 'interested', 'enrolled', 'active', 'completed', 'dropped');
--> statement-breakpoint
CREATE TYPE "public"."assessment_event_status" AS ENUM('draft', 'scheduled', 'completed', 'cancelled', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."assessment_event_registration_status" AS ENUM('interested', 'registered', 'attended', 'completed', 'no_show', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."founding_athlete_package_status" AS ENUM('offered', 'interested', 'reserved', 'active', 'completed', 'cancelled');
--> statement-breakpoint
CREATE TYPE "public"."founding_athlete_payment_status" AS ENUM('not_collected', 'deposit_recorded', 'paid_offline', 'comped', 'refunded');
--> statement-breakpoint
CREATE TYPE "public"."sponsor_readiness_status" AS ENUM('draft', 'needs_review', 'approved', 'share_ready', 'archived');
--> statement-breakpoint
CREATE TABLE "pilot_cohorts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"cohort_key" text NOT NULL,
	"description" text,
	"status" "pilot_cohort_status" DEFAULT 'draft' NOT NULL,
	"target_athlete_count" integer DEFAULT 0 NOT NULL,
	"enrolled_athlete_count" integer DEFAULT 0 NOT NULL,
	"completed_passport_count" integer DEFAULT 0 NOT NULL,
	"completed_assessment_count" integer DEFAULT 0 NOT NULL,
	"sponsor_campaign_count" integer DEFAULT 0 NOT NULL,
	"start_date" date,
	"end_date" date,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pilot_cohorts_cohort_key_unique" UNIQUE("cohort_key")
);
--> statement-breakpoint
CREATE TABLE "pilot_cohort_athletes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cohort_id" uuid NOT NULL,
	"athlete_id" uuid NOT NULL,
	"status" "pilot_cohort_athlete_status" DEFAULT 'invited' NOT NULL,
	"source" text,
	"notes" text,
	"joined_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cohort_id" uuid,
	"event_key" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"location" text,
	"event_date" date,
	"status" "assessment_event_status" DEFAULT 'draft' NOT NULL,
	"target_athlete_count" integer DEFAULT 0 NOT NULL,
	"registered_athlete_count" integer DEFAULT 0 NOT NULL,
	"completed_assessment_count" integer DEFAULT 0 NOT NULL,
	"completed_passport_count" integer DEFAULT 0 NOT NULL,
	"offer_name" text,
	"offer_price_cents" integer,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_events_event_key_unique" UNIQUE("event_key")
);
--> statement-breakpoint
CREATE TABLE "assessment_event_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"athlete_id" uuid,
	"prospect_name" text,
	"prospect_email" text,
	"prospect_phone" text,
	"parent_name" text,
	"parent_email" text,
	"sport" text,
	"graduation_year" text,
	"status" "assessment_event_registration_status" DEFAULT 'interested' NOT NULL,
	"source" text,
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "founding_athlete_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"cohort_id" uuid,
	"event_id" uuid,
	"package_key" text NOT NULL,
	"package_name" text NOT NULL,
	"status" "founding_athlete_package_status" DEFAULT 'offered' NOT NULL,
	"price_cents" integer,
	"payment_status" "founding_athlete_payment_status" DEFAULT 'not_collected' NOT NULL,
	"deposit_amount_cents" integer,
	"offline_payment_note" text,
	"deliverables" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"completed_deliverables" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"passport_id" uuid,
	"assessment_report_id" uuid,
	"share_link_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sponsor_readiness_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"athlete_id" uuid NOT NULL,
	"passport_id" uuid,
	"readiness_key" text NOT NULL,
	"status" "sponsor_readiness_status" DEFAULT 'draft' NOT NULL,
	"sponsor_categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"brand_safe_summary" text,
	"recommended_campaign_types" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"deliverable_readiness" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"risk_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"approval_status" "approval_status" DEFAULT 'draft' NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pilot_proof_metrics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cohort_id" uuid,
	"metric_date" date NOT NULL,
	"paid_athletes_count" integer DEFAULT 0 NOT NULL,
	"interested_athletes_count" integer DEFAULT 0 NOT NULL,
	"registered_athletes_count" integer DEFAULT 0 NOT NULL,
	"completed_profiles_count" integer DEFAULT 0 NOT NULL,
	"completed_assessments_count" integer DEFAULT 0 NOT NULL,
	"published_passports_count" integer DEFAULT 0 NOT NULL,
	"share_links_created_count" integer DEFAULT 0 NOT NULL,
	"sponsor_ready_athletes_count" integer DEFAULT 0 NOT NULL,
	"offline_revenue_cents" integer DEFAULT 0 NOT NULL,
	"sponsor_pipeline_cents" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pilot_cohort_athletes" ADD CONSTRAINT "pilot_cohort_athletes_cohort_id_pilot_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."pilot_cohorts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pilot_cohort_athletes" ADD CONSTRAINT "pilot_cohort_athletes_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "assessment_events" ADD CONSTRAINT "assessment_events_cohort_id_pilot_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."pilot_cohorts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "assessment_event_registrations" ADD CONSTRAINT "assessment_event_registrations_event_id_assessment_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."assessment_events"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "assessment_event_registrations" ADD CONSTRAINT "assessment_event_registrations_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "founding_athlete_packages" ADD CONSTRAINT "founding_athlete_packages_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "founding_athlete_packages" ADD CONSTRAINT "founding_athlete_packages_cohort_id_pilot_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."pilot_cohorts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "founding_athlete_packages" ADD CONSTRAINT "founding_athlete_packages_event_id_assessment_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."assessment_events"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "founding_athlete_packages" ADD CONSTRAINT "founding_athlete_packages_passport_id_athlete_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."athlete_passports"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "founding_athlete_packages" ADD CONSTRAINT "founding_athlete_packages_assessment_report_id_athlete_assessment_reports_id_fk" FOREIGN KEY ("assessment_report_id") REFERENCES "public"."athlete_assessment_reports"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "founding_athlete_packages" ADD CONSTRAINT "founding_athlete_packages_share_link_id_passport_share_links_id_fk" FOREIGN KEY ("share_link_id") REFERENCES "public"."passport_share_links"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sponsor_readiness_records" ADD CONSTRAINT "sponsor_readiness_records_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "sponsor_readiness_records" ADD CONSTRAINT "sponsor_readiness_records_passport_id_athlete_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."athlete_passports"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pilot_proof_metrics" ADD CONSTRAINT "pilot_proof_metrics_cohort_id_pilot_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."pilot_cohorts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "pilot_cohorts_cohort_key_idx" ON "pilot_cohorts" USING btree ("cohort_key");
--> statement-breakpoint
CREATE INDEX "pilot_cohorts_status_idx" ON "pilot_cohorts" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "pilot_cohorts_created_at_idx" ON "pilot_cohorts" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "pilot_cohort_athletes_cohort_athlete_unique" ON "pilot_cohort_athletes" USING btree ("cohort_id","athlete_id");
--> statement-breakpoint
CREATE INDEX "pilot_cohort_athletes_cohort_id_idx" ON "pilot_cohort_athletes" USING btree ("cohort_id");
--> statement-breakpoint
CREATE INDEX "pilot_cohort_athletes_athlete_id_idx" ON "pilot_cohort_athletes" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "pilot_cohort_athletes_status_idx" ON "pilot_cohort_athletes" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "pilot_cohort_athletes_created_at_idx" ON "pilot_cohort_athletes" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "assessment_events_cohort_id_idx" ON "assessment_events" USING btree ("cohort_id");
--> statement-breakpoint
CREATE INDEX "assessment_events_event_key_idx" ON "assessment_events" USING btree ("event_key");
--> statement-breakpoint
CREATE INDEX "assessment_events_status_idx" ON "assessment_events" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "assessment_events_event_date_idx" ON "assessment_events" USING btree ("event_date");
--> statement-breakpoint
CREATE INDEX "assessment_events_created_at_idx" ON "assessment_events" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_event_registrations_event_athlete_unique" ON "assessment_event_registrations" USING btree ("event_id","athlete_id");
--> statement-breakpoint
CREATE INDEX "assessment_event_registrations_event_id_idx" ON "assessment_event_registrations" USING btree ("event_id");
--> statement-breakpoint
CREATE INDEX "assessment_event_registrations_athlete_id_idx" ON "assessment_event_registrations" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "assessment_event_registrations_status_idx" ON "assessment_event_registrations" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "assessment_event_registrations_created_at_idx" ON "assessment_event_registrations" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "founding_athlete_packages_athlete_package_key_unique" ON "founding_athlete_packages" USING btree ("athlete_id","package_key");
--> statement-breakpoint
CREATE INDEX "founding_athlete_packages_athlete_id_idx" ON "founding_athlete_packages" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "founding_athlete_packages_cohort_id_idx" ON "founding_athlete_packages" USING btree ("cohort_id");
--> statement-breakpoint
CREATE INDEX "founding_athlete_packages_event_id_idx" ON "founding_athlete_packages" USING btree ("event_id");
--> statement-breakpoint
CREATE INDEX "founding_athlete_packages_status_idx" ON "founding_athlete_packages" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "founding_athlete_packages_payment_status_idx" ON "founding_athlete_packages" USING btree ("payment_status");
--> statement-breakpoint
CREATE INDEX "founding_athlete_packages_created_at_idx" ON "founding_athlete_packages" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "sponsor_readiness_records_athlete_readiness_key_unique" ON "sponsor_readiness_records" USING btree ("athlete_id","readiness_key");
--> statement-breakpoint
CREATE INDEX "sponsor_readiness_records_athlete_id_idx" ON "sponsor_readiness_records" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "sponsor_readiness_records_passport_id_idx" ON "sponsor_readiness_records" USING btree ("passport_id");
--> statement-breakpoint
CREATE INDEX "sponsor_readiness_records_status_idx" ON "sponsor_readiness_records" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "sponsor_readiness_records_approval_status_idx" ON "sponsor_readiness_records" USING btree ("approval_status");
--> statement-breakpoint
CREATE INDEX "sponsor_readiness_records_created_at_idx" ON "sponsor_readiness_records" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "pilot_proof_metrics_cohort_metric_date_unique" ON "pilot_proof_metrics" USING btree ("cohort_id","metric_date");
--> statement-breakpoint
CREATE INDEX "pilot_proof_metrics_cohort_id_idx" ON "pilot_proof_metrics" USING btree ("cohort_id");
--> statement-breakpoint
CREATE INDEX "pilot_proof_metrics_metric_date_idx" ON "pilot_proof_metrics" USING btree ("metric_date");
--> statement-breakpoint
CREATE INDEX "pilot_proof_metrics_created_at_idx" ON "pilot_proof_metrics" USING btree ("created_at");
