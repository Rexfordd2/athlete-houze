-- Additive many-to-one football program source mappings.
-- A canonical athletic program may be described by multiple official source records.
-- Keeps 0028 preferred-source columns on college_universe_athletic_programs.
-- Preview-safe. Does not replace 0028 identity columns.
-- Do not run on production without review.

CREATE TABLE IF NOT EXISTS "college_universe_athletic_program_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athletic_program_id" uuid NOT NULL REFERENCES "college_universe_athletic_programs"("id") ON DELETE CASCADE,
  "source_provider" text NOT NULL,
  "source_program_key" text NOT NULL,
  "source_url" text,
  "dataset_version" text,
  "applicable_season" text,
  "retrieved_at" timestamp with time zone,
  "verified_at" timestamp with time zone,
  "evidence_class" text NOT NULL DEFAULT 'official_bulk',
  "confidence" text NOT NULL DEFAULT 'medium',
  "source_status" text NOT NULL DEFAULT 'active',
  "metadata_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_program_sources_identity_uidx"
  ON "college_universe_athletic_program_sources" ("source_provider", "source_program_key");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_program_sources_program_idx"
  ON "college_universe_athletic_program_sources" ("athletic_program_id");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_program_sources_provider_version_idx"
  ON "college_universe_athletic_program_sources" ("source_provider", "dataset_version");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_program_sources_provider_season_idx"
  ON "college_universe_athletic_program_sources" ("source_provider", "applicable_season");--> statement-breakpoint

INSERT INTO "college_universe_athletic_program_sources" (
  "athletic_program_id",
  "source_provider",
  "source_program_key",
  "dataset_version",
  "verified_at",
  "evidence_class",
  "confidence",
  "source_status",
  "metadata_json"
)
SELECT
  p."id",
  p."source_provider",
  p."source_program_key",
  NULL,
  p."last_verified_at",
  CASE
    WHEN p."source_provider" = 'eada' THEN 'federal_sponsorship'
    WHEN p."source_provider" = 'reviewed_official_sample' THEN 'official_institution'
    ELSE 'official_bulk'
  END,
  CASE WHEN p."verification_status" = 'verified' THEN 'high' ELSE 'medium' END,
  'active',
  jsonb_build_object('backfilledFromPreferred', true)
FROM "college_universe_athletic_programs" AS p
WHERE p."source_provider" IS NOT NULL
  AND p."source_program_key" IS NOT NULL
ON CONFLICT ("source_provider", "source_program_key") DO NOTHING;
