-- Additive FitMap workflow correction: authenticated claim-only session owner,
-- versioned football source totals, and extra Browse search indexes.
-- Preview-safe. Does not drop college-universe tables or the legacy registry.
-- Do not run on production without review.

ALTER TABLE "recruiting_board_sessions"
  ADD COLUMN IF NOT EXISTS "authenticated_owner_user_id" uuid;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "recruiting_board_sessions"
    ADD CONSTRAINT "recruiting_board_sessions_authenticated_owner_fk"
    FOREIGN KEY ("authenticated_owner_user_id") REFERENCES "public"."users"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recruiting_board_sessions_authenticated_owner_idx"
  ON "recruiting_board_sessions" ("authenticated_owner_user_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_source_totals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" text NOT NULL,
  "dataset_name" text NOT NULL,
  "release_version" text NOT NULL,
  "source_url" text NOT NULL,
  "metric" text NOT NULL,
  "expected_count" integer,
  "imported_count" integer NOT NULL DEFAULT 0,
  "retrieved_at" timestamp with time zone,
  "status" text NOT NULL DEFAULT 'blocked',
  "notes" text NOT NULL DEFAULT '',
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_source_totals_provider_metric_uidx"
  ON "college_universe_source_totals" ("provider", "dataset_name", "release_version", "metric");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_institutions_type_idx"
  ON "college_universe_institutions" ("institution_type");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_institutions_ownership_idx"
  ON "college_universe_institutions" ("ownership_control");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_subdivision_idx"
  ON "college_universe_athletic_programs" ("subdivision");
