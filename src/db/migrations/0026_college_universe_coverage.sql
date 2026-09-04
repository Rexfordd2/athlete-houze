-- Additive college-universe coverage contract, source-role manifests, and search indexes.
-- Drops the unique OPEID index so branch campuses that share an OPEID can import.
-- Preview-safe. Does not replace 0025 tables or the legacy football registry.
-- Do not run on production without review.

DROP INDEX IF EXISTS "college_universe_institutions_opeid_uidx";--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_institutions_opeid_idx"
  ON "college_universe_institutions" ("opeid");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_division_idx"
  ON "college_universe_athletic_programs" ("division");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_conference_idx"
  ON "college_universe_athletic_programs" ("conference");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_status_idx"
  ON "college_universe_athletic_programs" ("program_status");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_verified_idx"
  ON "college_universe_athletic_programs" ("last_verified_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "college_universe_coverage_manifests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" text NOT NULL,
  "dataset_name" text NOT NULL,
  "release_version" text NOT NULL,
  "source_url" text NOT NULL,
  "source_role" text NOT NULL,
  "checksum" text,
  "imported_row_count" integer NOT NULL DEFAULT 0,
  "canonical_matches" integer NOT NULL DEFAULT 0,
  "created_records" integer NOT NULL DEFAULT 0,
  "updated_records" integer NOT NULL DEFAULT 0,
  "unchanged_records" integer NOT NULL DEFAULT 0,
  "rejected_records" integer NOT NULL DEFAULT 0,
  "unresolved_records" integer NOT NULL DEFAULT 0,
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "importer_version" text NOT NULL,
  "status" text NOT NULL DEFAULT 'queued',
  "summary_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_coverage_manifests_provider_dataset_uidx"
  ON "college_universe_coverage_manifests" ("provider", "dataset_name", "release_version");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_coverage_manifests_role_idx"
  ON "college_universe_coverage_manifests" ("source_role");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_coverage_manifests_status_idx"
  ON "college_universe_coverage_manifests" ("status");
