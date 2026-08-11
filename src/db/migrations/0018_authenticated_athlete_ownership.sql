-- Additive authenticated athlete ownership (Clerk subject → internal user → relationships + claims).
-- Does not rewrite historical migrations. No password or Clerk token storage.

CREATE TYPE "public"."account_status" AS ENUM('active', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."athlete_relationship_type" AS ENUM('athlete_self', 'guardian', 'coach', 'trainer', 'authorized_operator');--> statement-breakpoint
CREATE TYPE "public"."athlete_relationship_status" AS ENUM('pending', 'active', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."anonymous_claim_status" AS ENUM('open', 'claimed', 'expired', 'invalidated');--> statement-breakpoint
CREATE TYPE "public"."ownership_audit_action" AS ENUM('internal_user_created', 'athlete_ownership_created', 'anonymous_claim_completed', 'claim_replay_rejected', 'relationship_granted', 'relationship_revoked', 'unauthorized_access_attempt', 'ownership_changed', 'guardian_relationship_accepted');--> statement-breakpoint

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "clerk_subject" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "account_status" "account_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_clerk_subject_unique" ON "users" ("clerk_subject") WHERE "clerk_subject" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "athlete_user_relationships" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "relationship_type" "athlete_relationship_type" NOT NULL,
  "permission_scope" jsonb DEFAULT '{"read":[],"write":[]}'::jsonb NOT NULL,
  "status" "athlete_relationship_status" DEFAULT 'pending' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "accepted_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "created_by_user_id" uuid
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_user_relationships"
    ADD CONSTRAINT "athlete_user_relationships_athlete_id_athletes_id_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_user_relationships"
    ADD CONSTRAINT "athlete_user_relationships_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_user_relationships"
    ADD CONSTRAINT "athlete_user_relationships_created_by_user_id_users_id_fk"
    FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "athlete_user_relationships_athlete_idx" ON "athlete_user_relationships" ("athlete_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_user_relationships_user_idx" ON "athlete_user_relationships" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_user_relationships_status_idx" ON "athlete_user_relationships" ("status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "athlete_user_relationships_active_unique"
  ON "athlete_user_relationships" ("athlete_id", "user_id", "relationship_type")
  WHERE "status" = 'active';--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "anonymous_athlete_claims" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "claim_token_hash" text NOT NULL,
  "recruiting_session_id" uuid NOT NULL,
  "anonymous_athlete_key" text NOT NULL,
  "athlete_id" uuid,
  "user_id" uuid,
  "status" "anonymous_claim_status" DEFAULT 'open' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "claimed_at" timestamp with time zone,
  "invalidated_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  CONSTRAINT "anonymous_athlete_claims_claim_token_hash_unique" UNIQUE("claim_token_hash")
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "anonymous_athlete_claims"
    ADD CONSTRAINT "anonymous_athlete_claims_athlete_id_athletes_id_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "anonymous_athlete_claims"
    ADD CONSTRAINT "anonymous_athlete_claims_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "anonymous_athlete_claims_session_idx" ON "anonymous_athlete_claims" ("recruiting_session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "anonymous_athlete_claims_status_idx" ON "anonymous_athlete_claims" ("status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "anonymous_athlete_claims_expires_idx" ON "anonymous_athlete_claims" ("expires_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "ownership_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "action" "ownership_audit_action" NOT NULL,
  "actor_user_id" uuid,
  "athlete_id" uuid,
  "entity_type" text NOT NULL,
  "entity_id" text NOT NULL,
  "summary" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "ownership_audit_events"
    ADD CONSTRAINT "ownership_audit_events_actor_user_id_users_id_fk"
    FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "ownership_audit_events"
    ADD CONSTRAINT "ownership_audit_events_athlete_id_athletes_id_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "ownership_audit_events_action_created_idx" ON "ownership_audit_events" ("action", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ownership_audit_events_athlete_created_idx" ON "ownership_audit_events" ("athlete_id", "created_at");
