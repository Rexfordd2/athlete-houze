-- Additive unified operating-system layer: normalized signals, Athlete Houze
-- entitlement catalog, billing subscription state, and Campus Access.
-- Preview-safe: CREATE TABLE / INDEX IF NOT EXISTS only.
-- Does not alter app_reports, athlete_external_identities, or graph tables.
-- Does not enable live Stripe charges.

CREATE TABLE IF NOT EXISTS "athlete_signals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "source" text NOT NULL,
  "source_record_id" text NOT NULL,
  "category" text NOT NULL,
  "signal_type" text NOT NULL,
  "value_number" real,
  "value_text" text,
  "units" text,
  "occurred_at" timestamp with time zone NOT NULL,
  "ingested_at" timestamp with time zone NOT NULL,
  "confidence" real,
  "freshness" text NOT NULL,
  "source_url" text,
  "visibility" text NOT NULL DEFAULT 'unknown',
  "version" integer NOT NULL DEFAULT 1,
  "event_id" text NOT NULL,
  "identity_key" text NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_signals"
    ADD CONSTRAINT "athlete_signals_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_signals_identity_key_uidx"
  ON "athlete_signals" ("identity_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_signals_athlete_idx"
  ON "athlete_signals" ("athlete_id", "occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_signals_source_idx"
  ON "athlete_signals" ("athlete_id", "source");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_signals_type_idx"
  ON "athlete_signals" ("athlete_id", "signal_type");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "access_plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "is_active" text NOT NULL DEFAULT 'true',
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "access_plans_code_uidx"
  ON "access_plans" ("code");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "access_plan_entitlements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "plan_code" text NOT NULL,
  "entitlement_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "access_plan_entitlements_plan_key_uidx"
  ON "access_plan_entitlements" ("plan_code", "entitlement_key");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "access_grants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "subject_type" text NOT NULL,
  "subject_id" text NOT NULL,
  "plan_code" text NOT NULL,
  "entitlement_overrides" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "source" text NOT NULL DEFAULT 'admin_override',
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "access_grants_subject_idx"
  ON "access_grants" ("subject_type", "subject_id", "status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "access_grants_active_subject_plan_uidx"
  ON "access_grants" ("subject_type", "subject_id", "plan_code")
  WHERE "status" = 'active';--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "billing_subscription_states" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "subject_type" text NOT NULL,
  "subject_id" text NOT NULL,
  "provider" text NOT NULL DEFAULT 'stripe',
  "provider_subscription_id" text NOT NULL,
  "status" text NOT NULL,
  "plan_code" text NOT NULL,
  "seat_count" integer,
  "athlete_count" integer,
  "current_period_end" timestamp with time zone,
  "cancel_at" timestamp with time zone,
  "grace_period_ends_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "billing_subscription_provider_uidx"
  ON "billing_subscription_states" ("provider", "provider_subscription_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "billing_subscription_subject_idx"
  ON "billing_subscription_states" ("subject_type", "subject_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "campus_organizations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "campus_organizations_slug_uidx"
  ON "campus_organizations" ("slug");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "campus_memberships" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" text NOT NULL,
  "status" text NOT NULL DEFAULT 'invited',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_at" timestamp with time zone
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "campus_memberships"
    ADD CONSTRAINT "campus_memberships_org_fk"
    FOREIGN KEY ("organization_id") REFERENCES "public"."campus_organizations"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campus_memberships"
    ADD CONSTRAINT "campus_memberships_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "campus_memberships_org_user_uidx"
  ON "campus_memberships" ("organization_id", "user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campus_memberships_user_idx"
  ON "campus_memberships" ("user_id", "status");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "campus_athlete_authorizations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL,
  "athlete_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "revoked_at" timestamp with time zone
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "campus_athlete_authorizations"
    ADD CONSTRAINT "campus_athlete_auth_org_fk"
    FOREIGN KEY ("organization_id") REFERENCES "public"."campus_organizations"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campus_athlete_authorizations"
    ADD CONSTRAINT "campus_athlete_auth_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "campus_athlete_authorizations"
    ADD CONSTRAINT "campus_athlete_auth_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "campus_athlete_auth_active_uidx"
  ON "campus_athlete_authorizations" ("organization_id", "athlete_id", "user_id")
  WHERE "status" = 'active';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campus_athlete_auth_user_idx"
  ON "campus_athlete_authorizations" ("user_id", "status");
