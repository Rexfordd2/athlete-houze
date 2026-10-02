-- Durable operating jobs, evidence receipts, and the permitted athlete feed.
-- Additive. Does not alter app_reports or athlete graph tables.

CREATE TABLE IF NOT EXISTS "operating_consents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "user_id" uuid,
  "scope" text NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "granted_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_consents"
    ADD CONSTRAINT "operating_consents_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_consents"
    ADD CONSTRAINT "operating_consents_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "operating_consents_athlete_idx"
  ON "operating_consents" ("athlete_id", "status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "operating_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "user_id" uuid,
  "objective" text NOT NULL,
  "task_type" text NOT NULL,
  "state" text NOT NULL,
  "authorization_policy" text NOT NULL,
  "attempt_count" integer NOT NULL DEFAULT 0,
  "max_attempts" integer NOT NULL DEFAULT 3,
  "idempotency_key" text NOT NULL,
  "provider" text,
  "input_ref" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "result_ref" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "evidence_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "review_state" text NOT NULL DEFAULT 'not_required',
  "proposal_version" integer NOT NULL DEFAULT 0,
  "approved_proposal_hash" text,
  "authorization_plan_hash" text,
  "error_code" text,
  "error_message" text,
  "next_retry_at" timestamp with time zone,
  "parent_job_id" uuid,
  "correlation_id" text NOT NULL,
  "causation_id" text,
  "consent_id" uuid,
  "heartbeat_at" timestamp with time zone,
  "locked_by" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_jobs"
    ADD CONSTRAINT "operating_jobs_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_jobs"
    ADD CONSTRAINT "operating_jobs_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_jobs"
    ADD CONSTRAINT "operating_jobs_parent_fk"
    FOREIGN KEY ("parent_job_id") REFERENCES "public"."operating_jobs"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_jobs"
    ADD CONSTRAINT "operating_jobs_consent_fk"
    FOREIGN KEY ("consent_id") REFERENCES "public"."operating_consents"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "operating_jobs_athlete_idempotency_uidx"
  ON "operating_jobs" ("athlete_id", "idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "operating_jobs_state_idx"
  ON "operating_jobs" ("state", "next_retry_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "operating_jobs_athlete_idx"
  ON "operating_jobs" ("athlete_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "operating_jobs_correlation_idx"
  ON "operating_jobs" ("correlation_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "operating_job_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid NOT NULL,
  "athlete_id" uuid NOT NULL,
  "from_state" text,
  "to_state" text NOT NULL,
  "correlation_id" text NOT NULL,
  "detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_job_events"
    ADD CONSTRAINT "operating_job_events_job_fk"
    FOREIGN KEY ("job_id") REFERENCES "public"."operating_jobs"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "operating_job_events"
    ADD CONSTRAINT "operating_job_events_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "operating_job_events_job_idx"
  ON "operating_job_events" ("job_id", "created_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "evidence_receipts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid,
  "athlete_id" uuid NOT NULL,
  "source_system" text NOT NULL,
  "task_type" text NOT NULL,
  "status" text NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  "received_at" timestamp with time zone NOT NULL,
  "subject" text NOT NULL,
  "payload_reference" text,
  "ingest_ref" jsonb,
  "integrity_hash" text NOT NULL,
  "consent_id" uuid,
  "verification_status" text NOT NULL,
  "app_report_id" uuid,
  "idempotency_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "evidence_receipts"
    ADD CONSTRAINT "evidence_receipts_job_fk"
    FOREIGN KEY ("job_id") REFERENCES "public"."operating_jobs"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "evidence_receipts"
    ADD CONSTRAINT "evidence_receipts_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "evidence_receipts"
    ADD CONSTRAINT "evidence_receipts_consent_fk"
    FOREIGN KEY ("consent_id") REFERENCES "public"."operating_consents"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "evidence_receipts_source_idempotency_uidx"
  ON "evidence_receipts" ("source_system", "idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "evidence_receipts_athlete_idx"
  ON "evidence_receipts" ("athlete_id", "received_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "evidence_receipts_job_idx"
  ON "evidence_receipts" ("job_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "athlete_delivery_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "job_id" uuid,
  "kind" text NOT NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "evidence_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source_system" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_delivery_items"
    ADD CONSTRAINT "athlete_delivery_items_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_delivery_items"
    ADD CONSTRAINT "athlete_delivery_items_job_fk"
    FOREIGN KEY ("job_id") REFERENCES "public"."operating_jobs"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "athlete_delivery_items_athlete_idx"
  ON "athlete_delivery_items" ("athlete_id", "created_at");
