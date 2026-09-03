-- Program-level identity and search support for the versioned college-football universe.
-- Additive and reversible: existing program ids/public keys remain unchanged.
-- Multiple independently branded football programs may belong to one canonical institution.

ALTER TABLE "college_universe_athletic_programs"
  ADD COLUMN IF NOT EXISTS "program_name" text,
  ADD COLUMN IF NOT EXISTS "normalized_program_name" text,
  ADD COLUMN IF NOT EXISTS "source_provider" text,
  ADD COLUMN IF NOT EXISTS "source_program_key" text;--> statement-breakpoint

UPDATE "college_universe_athletic_programs" AS p
SET
  "program_name" = COALESCE(NULLIF(p."program_name", ''), i."official_name"),
  "normalized_program_name" = COALESCE(
    NULLIF(p."normalized_program_name", ''),
    trim(regexp_replace(
      regexp_replace(lower(i."official_name"), '[^a-z0-9]+', ' ', 'g'),
      '\\s+',
      ' ',
      'g'
    ))
  )
FROM "college_universe_institutions" AS i
WHERE i."id" = p."institution_id"
  AND (p."program_name" IS NULL OR p."normalized_program_name" IS NULL);--> statement-breakpoint

ALTER TABLE "college_universe_athletic_programs"
  ALTER COLUMN "program_name" SET NOT NULL,
  ALTER COLUMN "normalized_program_name" SET NOT NULL;--> statement-breakpoint

DROP INDEX IF EXISTS "college_universe_programs_inst_sport_gender_uidx";--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_inst_sport_idx"
  ON "college_universe_athletic_programs"
  ("institution_id", "sport", "gender_category", "designation");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "college_universe_programs_name_idx"
  ON "college_universe_athletic_programs" ("normalized_program_name");--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "college_universe_programs_source_identity_uidx"
  ON "college_universe_athletic_programs" ("source_provider", "source_program_key")
  WHERE "source_provider" IS NOT NULL AND "source_program_key" IS NOT NULL;