-- A missing sport stays missing. Existing primary_sport values are not rewritten.
ALTER TABLE "athletes" ALTER COLUMN "primary_sport" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "athletes" ALTER COLUMN "primary_sport" DROP NOT NULL;
