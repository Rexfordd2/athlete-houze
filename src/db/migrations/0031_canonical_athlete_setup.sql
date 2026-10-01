-- Additive canonical Setup fields on athletes.
-- Does not rewrite recruiting intake snapshots or delete existing rows.

ALTER TABLE "athletes" ADD COLUMN IF NOT EXISTS "classification" text NOT NULL DEFAULT 'adult';--> statement-breakpoint
ALTER TABLE "athletes" ADD COLUMN IF NOT EXISTS "primary_sport" text NOT NULL DEFAULT 'football';--> statement-breakpoint
ALTER TABLE "athletes" ADD COLUMN IF NOT EXISTS "position_code" text;--> statement-breakpoint
ALTER TABLE "athletes" ADD COLUMN IF NOT EXISTS "home_state" text;
