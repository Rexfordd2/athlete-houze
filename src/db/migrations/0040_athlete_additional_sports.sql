-- Optional sports beyond the athlete's primary sport.
-- Primary sport remains athletes.primary_sport. This table is not a backfill
-- of that column, and it does not rewrite existing athlete rows.

CREATE TABLE IF NOT EXISTS "athlete_additional_sports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "sport_code" text NOT NULL,
  "role_code" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_additional_sports"
    ADD CONSTRAINT "athlete_additional_sports_athlete_fk"
    FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id")
    ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "athlete_additional_sports"
    ADD CONSTRAINT "athlete_additional_sports_code_chk"
    CHECK ("sport_code" IN ('football', 'basketball', 'soccer', 'track-and-field', 'baseball'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_additional_sports_athlete_sport_uidx"
  ON "athlete_additional_sports" ("athlete_id", "sport_code");--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "athlete_additional_sports_athlete_idx"
  ON "athlete_additional_sports" ("athlete_id");
