-- Additive Intelligence Spine tables for Vanta / NIL Roster report ingestion.
-- Preview-safe: CREATE TABLE IF NOT EXISTS + CREATE INDEX IF NOT EXISTS only.
-- Does not alter existing Athlete Graph, Passport, or Autopilot tables.
-- Does not reset or truncate data.

CREATE TABLE IF NOT EXISTS "athlete_external_identities" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "source_app" text NOT NULL,
  "external_athlete_id" text NOT NULL,
  "status" text NOT NULL DEFAULT 'linked',
  "linked_by" text NOT NULL DEFAULT 'system',
  "linked_by_user_id" uuid,
  "conflict_note" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewed_at" timestamp with time zone
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_external_identities"
    ADD CONSTRAINT "athlete_external_identities_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_external_identities"
    ADD CONSTRAINT "athlete_external_identities_user_fk"
    FOREIGN KEY ("linked_by_user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_external_identities_source_external_uidx"
  ON "athlete_external_identities" ("source_app", "external_athlete_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_external_identities_athlete_idx"
  ON "athlete_external_identities" ("athlete_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_external_identities_status_idx"
  ON "athlete_external_identities" ("status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "app_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "schema_version" text NOT NULL,
  "event_id" text NOT NULL,
  "event_type" text NOT NULL,
  "source_app" text NOT NULL,
  "source_environment" text NOT NULL,
  "external_athlete_id" text NOT NULL,
  "athlete_id" uuid,
  "identity_status" text NOT NULL DEFAULT 'unresolved',
  "occurred_at" timestamp with time zone NOT NULL,
  "reported_at" timestamp with time zone NOT NULL,
  "idempotency_key" text NOT NULL,
  "payload" jsonb NOT NULL,
  "units" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "confidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "consent" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "raw_body_hash" text NOT NULL,
  "processing_status" text NOT NULL DEFAULT 'accepted',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "app_reports"
    ADD CONSTRAINT "app_reports_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "app_reports_source_idempotency_uidx"
  ON "app_reports" ("source_app", "idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_reports_source_event_uidx"
  ON "app_reports" ("source_app", "event_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_reports_athlete_idx"
  ON "app_reports" ("athlete_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_reports_external_athlete_idx"
  ON "app_reports" ("source_app", "external_athlete_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_reports_occurred_idx"
  ON "app_reports" ("occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_reports_event_type_idx"
  ON "app_reports" ("event_type");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "intelligence_briefs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "stakeholder_role" text NOT NULL,
  "brief_json" jsonb NOT NULL,
  "evidence_version" text NOT NULL,
  "evidence_event_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "generator" text NOT NULL DEFAULT 'deterministic',
  "generated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "stale_after" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "intelligence_briefs"
    ADD CONSTRAINT "intelligence_briefs_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "intelligence_briefs_athlete_role_idx"
  ON "intelligence_briefs" ("athlete_id", "stakeholder_role");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "intelligence_briefs_evidence_version_idx"
  ON "intelligence_briefs" ("evidence_version");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "app_report_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "outcome" text NOT NULL,
  "source_app" text,
  "event_id" text,
  "idempotency_key" text,
  "athlete_id" uuid,
  "external_athlete_id" text,
  "error_code" text,
  "detail" text,
  "request_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "app_report_audit_outcome_idx"
  ON "app_report_audit_events" ("outcome");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_report_audit_created_idx"
  ON "app_report_audit_events" ("created_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "intelligence_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "evidence_version" text NOT NULL,
  "graph_json" jsonb NOT NULL,
  "passport_json" jsonb NOT NULL,
  "momentum_json" jsonb NOT NULL,
  "autopilot_json" jsonb NOT NULL,
  "report_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "intelligence_snapshots"
    ADD CONSTRAINT "intelligence_snapshots_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "intelligence_snapshots_athlete_idx"
  ON "intelligence_snapshots" ("athlete_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "intelligence_snapshots_athlete_version_uidx"
  ON "intelligence_snapshots" ("athlete_id", "evidence_version");--> statement-breakpoint
