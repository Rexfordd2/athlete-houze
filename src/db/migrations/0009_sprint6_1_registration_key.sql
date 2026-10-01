-- Sprint 6.1: deterministic registration_key for idempotent prospect registrations

ALTER TABLE "assessment_event_registrations"
  ADD COLUMN IF NOT EXISTS "registration_key" text;
--> statement-breakpoint
UPDATE "assessment_event_registrations"
SET "registration_key" = CASE
  WHEN "athlete_id" IS NOT NULL THEN 'athlete:' || "athlete_id"::text
  WHEN "prospect_email" IS NOT NULL AND trim("prospect_email") <> '' THEN
    'email:' || lower(trim("prospect_email"))
  WHEN "prospect_phone" IS NOT NULL AND regexp_replace("prospect_phone", '[^0-9]', '', 'g') <> '' THEN
    'phone:' || regexp_replace("prospect_phone", '[^0-9]', '', 'g')
  WHEN "prospect_name" IS NOT NULL AND trim("prospect_name") <> ''
    AND "sport" IS NOT NULL AND trim("sport") <> ''
    AND "graduation_year" IS NOT NULL AND trim("graduation_year") <> '' THEN
    'prospect:'
    || lower(trim(regexp_replace("prospect_name", '\s+', ' ', 'g')))
    || ':'
    || lower(trim(regexp_replace("sport", '\s+', ' ', 'g')))
    || ':'
    || lower(trim(regexp_replace("graduation_year", '\s+', ' ', 'g')))
  ELSE 'legacy:' || "id"::text
END
WHERE "registration_key" IS NULL;
--> statement-breakpoint
DELETE FROM "assessment_event_registrations" a
USING "assessment_event_registrations" b
WHERE a."event_id" = b."event_id"
  AND a."registration_key" = b."registration_key"
  AND a."id" > b."id";
--> statement-breakpoint
ALTER TABLE "assessment_event_registrations"
  ALTER COLUMN "registration_key" SET NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "assessment_event_registrations_event_registration_key_unique"
  ON "assessment_event_registrations" ("event_id", "registration_key");
