-- Athlete-supplied Hudl film links and SportsRecruits profile links.
-- Additive. A public URL is stored as a link, never as a live provider sync.
-- relationship cannot be a connected sync.

CREATE TABLE IF NOT EXISTS "athlete_portfolio_consents" (
  "athlete_id" uuid PRIMARY KEY NOT NULL,
  "granted_at" timestamp with time zone,
  "granted_by_user_id" uuid,
  "granted_by_role" text,
  "revoked_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_portfolio_consents"
    ADD CONSTRAINT "athlete_portfolio_consents_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_portfolio_consents"
    ADD CONSTRAINT "athlete_portfolio_consents_user_fk"
    FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "athlete_portfolio_links" (
  "id" uuid PRIMARY KEY NOT NULL,
  "athlete_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "relationship" text NOT NULL,
  "canonical_url" text NOT NULL,
  "embed_url" text,
  "captured_at" timestamp with time zone NOT NULL,
  "supplied_by_user_id" uuid NOT NULL,
  "supplied_by_role" text NOT NULL,
  "recheck_by" timestamp with time zone NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "broken_at" timestamp with time zone,
  "import_statement" text,
  "import_captured_at" timestamp with time zone,
  "import_supplied_by_user_id" uuid,
  "import_supplied_by_role" text,
  "import_recheck_by" timestamp with time zone,
  "import_expires_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_portfolio_links"
    ADD CONSTRAINT "athlete_portfolio_links_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_portfolio_links"
    ADD CONSTRAINT "athlete_portfolio_links_supplier_fk"
    FOREIGN KEY ("supplied_by_user_id") REFERENCES "public"."users"("id")
    ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_portfolio_links"
    ADD CONSTRAINT "athlete_portfolio_links_import_supplier_fk"
    FOREIGN KEY ("import_supplied_by_user_id") REFERENCES "public"."users"("id")
    ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_portfolio_links"
    ADD CONSTRAINT "athlete_portfolio_links_provider_check"
    CHECK ("provider" IN ('hudl', 'sportsrecruits'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_portfolio_links"
    ADD CONSTRAINT "athlete_portfolio_links_relationship_check"
    CHECK ("relationship" IN (
      'external_link_only',
      'athlete_authorized_imported_evidence'
    ));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_portfolio_links_one_active_provider"
  ON "athlete_portfolio_links" ("athlete_id", "provider");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_portfolio_links_one_active_url"
  ON "athlete_portfolio_links" ("athlete_id", "canonical_url");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "athlete_portfolio_links_athlete_idx"
  ON "athlete_portfolio_links" ("athlete_id");
