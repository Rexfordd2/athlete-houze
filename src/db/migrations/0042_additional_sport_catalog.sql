-- Widen the additional-sport check to the typed catalog.
-- Existing rows are not rewritten. Primary sport stays on athletes.primary_sport.
ALTER TABLE "athlete_additional_sports" DROP CONSTRAINT IF EXISTS "athlete_additional_sports_code_chk";
--> statement-breakpoint
ALTER TABLE "athlete_additional_sports"
  ADD CONSTRAINT "athlete_additional_sports_code_chk"
  CHECK ("sport_code" IN (
    'football',
    'basketball',
    'soccer',
    'track-and-field',
    'cross-country',
    'baseball',
    'softball',
    'volleyball',
    'beach-volleyball',
    'tennis',
    'golf',
    'wrestling',
    'swimming-and-diving',
    'water-polo',
    'rowing',
    'lacrosse',
    'field-hockey',
    'ice-hockey',
    'gymnastics',
    'fencing',
    'rifle',
    'bowling',
    'skiing'
  ));
