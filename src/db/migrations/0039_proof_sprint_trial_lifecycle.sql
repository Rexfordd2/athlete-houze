-- Additive Proof Sprint 60-day trial lifecycle ledger.
-- Operator-controlled, athlete-scoped activations with partner acknowledgments.
-- Preview-safe: CREATE TABLE / INDEX IF NOT EXISTS only.
-- Does not charge customers, auto-renew, or weaken consent.
-- Does not alter founding_athlete_packages payment semantics.

CREATE TABLE IF NOT EXISTS "proof_sprint_partner_acknowledgments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "package_id" uuid NOT NULL,
  "partner" text NOT NULL,
  "external_account_id" text NOT NULL,
  "acknowledgment_id" text NOT NULL,
  "signature_verified_at" timestamp with time zone NOT NULL,
  "expires_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "proof_sprint_partner_acknowledgments"
    ADD CONSTRAINT "proof_sprint_partner_acks_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "proof_sprint_partner_acknowledgments"
    ADD CONSTRAINT "proof_sprint_partner_acks_package_fk"
    FOREIGN KEY ("package_id") REFERENCES "public"."founding_athlete_packages"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "proof_sprint_partner_acks_partner_ack_uidx"
  ON "proof_sprint_partner_acknowledgments" ("partner", "acknowledgment_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proof_sprint_partner_acks_athlete_pkg_idx"
  ON "proof_sprint_partner_acknowledgments" ("athlete_id", "package_id", "partner");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "proof_sprint_trial_activations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "package_id" uuid NOT NULL,
  "athlete_id" uuid NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "access_grant_id" uuid,
  "activated_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "operator_user_id" text,
  "evidence_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "vanta_acknowledgment_id" uuid,
  "nil_roster_acknowledgment_id" uuid,
  "failure_code" text,
  "failure_detail" text,
  "revoked_at" timestamp with time zone,
  "revoke_reason" text,
  "idempotency_key" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "proof_sprint_trial_activations"
    ADD CONSTRAINT "proof_sprint_trial_activations_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "proof_sprint_trial_activations"
    ADD CONSTRAINT "proof_sprint_trial_activations_package_fk"
    FOREIGN KEY ("package_id") REFERENCES "public"."founding_athlete_packages"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "proof_sprint_trial_activations"
    ADD CONSTRAINT "proof_sprint_trial_activations_grant_fk"
    FOREIGN KEY ("access_grant_id") REFERENCES "public"."access_grants"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "proof_sprint_trial_activations"
    ADD CONSTRAINT "proof_sprint_trial_activations_vanta_ack_fk"
    FOREIGN KEY ("vanta_acknowledgment_id")
    REFERENCES "public"."proof_sprint_partner_acknowledgments"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "proof_sprint_trial_activations"
    ADD CONSTRAINT "proof_sprint_trial_activations_nil_ack_fk"
    FOREIGN KEY ("nil_roster_acknowledgment_id")
    REFERENCES "public"."proof_sprint_partner_acknowledgments"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "proof_sprint_trial_activations_package_uidx"
  ON "proof_sprint_trial_activations" ("package_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "proof_sprint_trial_activations_idempotency_uidx"
  ON "proof_sprint_trial_activations" ("idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proof_sprint_trial_activations_athlete_status_idx"
  ON "proof_sprint_trial_activations" ("athlete_id", "status");--> statement-breakpoint

INSERT INTO "access_plans" ("code", "name", "is_active", "metadata")
SELECT
  'proof_sprint_trial',
  'Proof Sprint 60-day trial',
  'true',
  '{"renewal":"none","automaticRenewal":false,"durationDays":60}'::jsonb
WHERE NOT EXISTS (
  SELECT 1 FROM "access_plans" WHERE "code" = 'proof_sprint_trial'
);--> statement-breakpoint

INSERT INTO "access_plan_entitlements" ("plan_code", "entitlement_key")
SELECT 'proof_sprint_trial', entitlement_key
FROM (VALUES
  ('athlete_graph.basic'),
  ('athlete_graph.full'),
  ('integrations.connect'),
  ('intelligence.basic'),
  ('intelligence.cross_source'),
  ('autopilot.basic'),
  ('recruiting.fitmap'),
  ('stakeholder.parent')
) AS e(entitlement_key)
WHERE NOT EXISTS (
  SELECT 1 FROM "access_plan_entitlements" ape
  WHERE ape.plan_code = 'proof_sprint_trial'
    AND ape.entitlement_key = e.entitlement_key
);