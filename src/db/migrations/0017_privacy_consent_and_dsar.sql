-- Additive Phase 12 privacy consent + DSAR request queue (no auto deletion).

CREATE TYPE "public"."consent_source" AS ENUM('football_save', 'progressive_guardian', 'privacy_page', 'privacy_request');--> statement-breakpoint
CREATE TYPE "public"."age_gate_value" AS ENUM('thirteen_plus', 'under_thirteen', 'prefer_not');--> statement-breakpoint
CREATE TYPE "public"."dsar_request_type" AS ENUM('delete', 'export');--> statement-breakpoint
CREATE TYPE "public"."dsar_request_status" AS ENUM('received', 'in_review', 'completed', 'rejected');--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "consent_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid,
  "session_id" text,
  "source" "consent_source" NOT NULL,
  "version" text NOT NULL,
  "policy_version" text NOT NULL,
  "youth_path" boolean DEFAULT false NOT NULL,
  "guardian_acknowledged" boolean DEFAULT false NOT NULL,
  "age_gate" "age_gate_value",
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "data_subject_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "request_type" "dsar_request_type" NOT NULL,
  "status" "dsar_request_status" DEFAULT 'received' NOT NULL,
  "contact_email" text NOT NULL,
  "athlete_ref" text,
  "session_id" text,
  "notes" text,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "consent_records_session_id_idx" ON "consent_records" ("session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "consent_records_athlete_id_idx" ON "consent_records" ("athlete_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "consent_records_created_at_idx" ON "consent_records" ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "data_subject_requests_status_idx" ON "data_subject_requests" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "data_subject_requests_created_at_idx" ON "data_subject_requests" ("created_at");
