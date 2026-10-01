-- Sprint 7: GTM Proof + Partner Pipeline layer

CREATE TYPE "public"."gtm_contact_type" AS ENUM('parent', 'athlete', 'coach', 'school_admin', 'club_operator', 'facility_owner', 'sponsor', 'advisor', 'investor', 'other');
--> statement-breakpoint
CREATE TYPE "public"."gtm_contact_status" AS ENUM('new', 'contacted', 'interested', 'qualified', 'not_fit', 'converted', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."gtm_relationship_strength" AS ENUM('cold', 'warm', 'trusted', 'champion');
--> statement-breakpoint
CREATE TYPE "public"."discovery_interview_segment" AS ENUM('athlete', 'parent', 'coach', 'school', 'club', 'facility', 'sponsor', 'advisor', 'investor');
--> statement-breakpoint
CREATE TYPE "public"."discovery_interview_status" AS ENUM('scheduled', 'completed', 'cancelled', 'no_show', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."partner_type" AS ENUM('school', 'club', 'facility', 'sponsor', 'advisor', 'investor', 'community_org', 'other');
--> statement-breakpoint
CREATE TYPE "public"."partner_pipeline_stage" AS ENUM('identified', 'contacted', 'meeting_scheduled', 'discovery_completed', 'proposal_sent', 'pilot_committed', 'loi_received', 'active', 'declined', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."partner_priority" AS ENUM('low', 'medium', 'high', 'critical');
--> statement-breakpoint
CREATE TYPE "public"."pilot_commitment_type" AS ENUM('founding_athlete_reservation', 'school_pilot', 'club_pilot', 'facility_pilot', 'sponsor_interest', 'sponsor_loi', 'advisor_commitment', 'investor_interest', 'other');
--> statement-breakpoint
CREATE TYPE "public"."pilot_commitment_status" AS ENUM('draft', 'verbal', 'written', 'loi_received', 'active', 'completed', 'cancelled', 'archived');
--> statement-breakpoint
CREATE TYPE "public"."commitment_evidence_type" AS ENUM('none', 'note', 'email_copy', 'uploaded_doc_reference', 'signed_loi_reference', 'offline_payment_note');
--> statement-breakpoint
CREATE TYPE "public"."outreach_audience" AS ENUM('parent', 'athlete', 'coach', 'school', 'club', 'facility', 'sponsor', 'advisor', 'investor');
--> statement-breakpoint
CREATE TYPE "public"."outreach_draft_type" AS ENUM('intro', 'follow_up', 'pilot_invite', 'sponsor_pitch', 'loi_request', 'thank_you', 'update');
--> statement-breakpoint
CREATE TYPE "public"."outreach_channel" AS ENUM('email_stub', 'sms_stub', 'call_script', 'dm_stub', 'in_person_script');
--> statement-breakpoint
CREATE TYPE "public"."outreach_draft_status" AS ENUM('draft', 'approved', 'archived');
--> statement-breakpoint
CREATE TABLE "gtm_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_key" text NOT NULL,
	"contact_type" "gtm_contact_type" NOT NULL,
	"display_name" text NOT NULL,
	"organization_name" text,
	"role_title" text,
	"email" text,
	"phone" text,
	"location" text,
	"source" text,
	"status" "gtm_contact_status" DEFAULT 'new' NOT NULL,
	"relationship_strength" "gtm_relationship_strength",
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gtm_contacts_contact_key_unique" UNIQUE("contact_key")
);
--> statement-breakpoint
CREATE TABLE "customer_discovery_interviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid,
	"interview_key" text NOT NULL,
	"segment" "discovery_interview_segment" NOT NULL,
	"status" "discovery_interview_status" DEFAULT 'scheduled' NOT NULL,
	"interview_date" date,
	"pain_score" integer,
	"willingness_to_pay_score" integer,
	"urgency_score" integer,
	"trust_score" integer,
	"summary" text,
	"key_pains" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"objections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"requested_features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"quoted_language" text,
	"follow_up_needed" boolean DEFAULT false NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_discovery_interviews_interview_key_unique" UNIQUE("interview_key")
);
--> statement-breakpoint
CREATE TABLE "partner_pipeline_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"partner_key" text NOT NULL,
	"partner_type" "partner_type" NOT NULL,
	"name" text NOT NULL,
	"primary_contact_id" uuid,
	"stage" "partner_pipeline_stage" DEFAULT 'identified' NOT NULL,
	"priority" "partner_priority" DEFAULT 'medium' NOT NULL,
	"estimated_value_cents" integer,
	"probability" integer,
	"target_close_date" date,
	"notes" text,
	"next_step" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_pipeline_records_partner_key_unique" UNIQUE("partner_key")
);
--> statement-breakpoint
CREATE TABLE "pilot_commitments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"commitment_key" text NOT NULL,
	"commitment_type" "pilot_commitment_type" NOT NULL,
	"contact_id" uuid,
	"partner_id" uuid,
	"cohort_id" uuid,
	"athlete_id" uuid,
	"package_id" uuid,
	"status" "pilot_commitment_status" DEFAULT 'draft' NOT NULL,
	"amount_cents" integer,
	"is_revenue_confirmed" boolean DEFAULT false NOT NULL,
	"evidence_type" "commitment_evidence_type" DEFAULT 'none' NOT NULL,
	"evidence_summary" text,
	"start_date" date,
	"end_date" date,
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pilot_commitments_commitment_key_unique" UNIQUE("commitment_key")
);
--> statement-breakpoint
CREATE TABLE "outreach_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contact_id" uuid,
	"partner_id" uuid,
	"audience" "outreach_audience" NOT NULL,
	"draft_type" "outreach_draft_type" NOT NULL,
	"channel" "outreach_channel" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"status" "outreach_draft_status" DEFAULT 'draft' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gtm_proof_metrics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"metric_key" text NOT NULL,
	"metric_date" date NOT NULL,
	"cohort_id" uuid,
	"interviews_completed_count" integer DEFAULT 0 NOT NULL,
	"parent_interviews_count" integer DEFAULT 0 NOT NULL,
	"athlete_interviews_count" integer DEFAULT 0 NOT NULL,
	"coach_interviews_count" integer DEFAULT 0 NOT NULL,
	"sponsor_interviews_count" integer DEFAULT 0 NOT NULL,
	"qualified_contacts_count" integer DEFAULT 0 NOT NULL,
	"founding_reservations_count" integer DEFAULT 0 NOT NULL,
	"active_packages_count" integer DEFAULT 0 NOT NULL,
	"completed_passports_count" integer DEFAULT 0 NOT NULL,
	"published_passports_count" integer DEFAULT 0 NOT NULL,
	"pilot_commitments_count" integer DEFAULT 0 NOT NULL,
	"sponsor_pipeline_count" integer DEFAULT 0 NOT NULL,
	"sponsor_loi_count" integer DEFAULT 0 NOT NULL,
	"confirmed_revenue_cents" integer DEFAULT 0 NOT NULL,
	"pipeline_value_cents" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gtm_proof_metrics_metric_key_unique" UNIQUE("metric_key")
);
--> statement-breakpoint
ALTER TABLE "customer_discovery_interviews" ADD CONSTRAINT "customer_discovery_interviews_contact_id_gtm_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."gtm_contacts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "partner_pipeline_records" ADD CONSTRAINT "partner_pipeline_records_primary_contact_id_gtm_contacts_id_fk" FOREIGN KEY ("primary_contact_id") REFERENCES "public"."gtm_contacts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pilot_commitments" ADD CONSTRAINT "pilot_commitments_contact_id_gtm_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."gtm_contacts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pilot_commitments" ADD CONSTRAINT "pilot_commitments_partner_id_partner_pipeline_records_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partner_pipeline_records"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pilot_commitments" ADD CONSTRAINT "pilot_commitments_cohort_id_pilot_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."pilot_cohorts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pilot_commitments" ADD CONSTRAINT "pilot_commitments_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "pilot_commitments" ADD CONSTRAINT "pilot_commitments_package_id_founding_athlete_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."founding_athlete_packages"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "outreach_drafts" ADD CONSTRAINT "outreach_drafts_contact_id_gtm_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."gtm_contacts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "outreach_drafts" ADD CONSTRAINT "outreach_drafts_partner_id_partner_pipeline_records_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."partner_pipeline_records"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "gtm_proof_metrics" ADD CONSTRAINT "gtm_proof_metrics_cohort_id_pilot_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."pilot_cohorts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "gtm_contacts_contact_key_idx" ON "gtm_contacts" USING btree ("contact_key");
--> statement-breakpoint
CREATE INDEX "gtm_contacts_contact_type_idx" ON "gtm_contacts" USING btree ("contact_type");
--> statement-breakpoint
CREATE INDEX "gtm_contacts_status_idx" ON "gtm_contacts" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "gtm_contacts_organization_name_idx" ON "gtm_contacts" USING btree ("organization_name");
--> statement-breakpoint
CREATE INDEX "gtm_contacts_created_at_idx" ON "gtm_contacts" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "customer_discovery_interviews_contact_id_idx" ON "customer_discovery_interviews" USING btree ("contact_id");
--> statement-breakpoint
CREATE INDEX "customer_discovery_interviews_interview_key_idx" ON "customer_discovery_interviews" USING btree ("interview_key");
--> statement-breakpoint
CREATE INDEX "customer_discovery_interviews_segment_idx" ON "customer_discovery_interviews" USING btree ("segment");
--> statement-breakpoint
CREATE INDEX "customer_discovery_interviews_status_idx" ON "customer_discovery_interviews" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "customer_discovery_interviews_interview_date_idx" ON "customer_discovery_interviews" USING btree ("interview_date");
--> statement-breakpoint
CREATE INDEX "customer_discovery_interviews_created_at_idx" ON "customer_discovery_interviews" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "partner_pipeline_records_partner_key_idx" ON "partner_pipeline_records" USING btree ("partner_key");
--> statement-breakpoint
CREATE INDEX "partner_pipeline_records_partner_type_idx" ON "partner_pipeline_records" USING btree ("partner_type");
--> statement-breakpoint
CREATE INDEX "partner_pipeline_records_stage_idx" ON "partner_pipeline_records" USING btree ("stage");
--> statement-breakpoint
CREATE INDEX "partner_pipeline_records_priority_idx" ON "partner_pipeline_records" USING btree ("priority");
--> statement-breakpoint
CREATE INDEX "partner_pipeline_records_created_at_idx" ON "partner_pipeline_records" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_commitment_key_idx" ON "pilot_commitments" USING btree ("commitment_key");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_commitment_type_idx" ON "pilot_commitments" USING btree ("commitment_type");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_status_idx" ON "pilot_commitments" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_contact_id_idx" ON "pilot_commitments" USING btree ("contact_id");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_partner_id_idx" ON "pilot_commitments" USING btree ("partner_id");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_cohort_id_idx" ON "pilot_commitments" USING btree ("cohort_id");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_athlete_id_idx" ON "pilot_commitments" USING btree ("athlete_id");
--> statement-breakpoint
CREATE INDEX "pilot_commitments_created_at_idx" ON "pilot_commitments" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "outreach_drafts_contact_id_idx" ON "outreach_drafts" USING btree ("contact_id");
--> statement-breakpoint
CREATE INDEX "outreach_drafts_partner_id_idx" ON "outreach_drafts" USING btree ("partner_id");
--> statement-breakpoint
CREATE INDEX "outreach_drafts_audience_idx" ON "outreach_drafts" USING btree ("audience");
--> statement-breakpoint
CREATE INDEX "outreach_drafts_draft_type_idx" ON "outreach_drafts" USING btree ("draft_type");
--> statement-breakpoint
CREATE INDEX "outreach_drafts_status_idx" ON "outreach_drafts" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "outreach_drafts_created_at_idx" ON "outreach_drafts" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "gtm_proof_metrics_metric_date_idx" ON "gtm_proof_metrics" USING btree ("metric_date");
--> statement-breakpoint
CREATE INDEX "gtm_proof_metrics_cohort_id_idx" ON "gtm_proof_metrics" USING btree ("cohort_id");
--> statement-breakpoint
CREATE INDEX "gtm_proof_metrics_metric_key_idx" ON "gtm_proof_metrics" USING btree ("metric_key");
--> statement-breakpoint
CREATE INDEX "gtm_proof_metrics_created_at_idx" ON "gtm_proof_metrics" USING btree ("created_at");
