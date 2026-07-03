-- Sprint 8.1: Demo readiness + privacy hardening

-- Attach orphan readiness checks to default demo session when safe
UPDATE "demo_readiness_checks"
SET "session_id" = (
  SELECT "id" FROM "demo_sessions"
  WHERE "session_key" = 'founder-demo-main'
  LIMIT 1
)
WHERE "session_id" IS NULL
  AND EXISTS (
    SELECT 1 FROM "demo_sessions"
    WHERE "session_key" = 'founder-demo-main'
  );
--> statement-breakpoint
DELETE FROM "demo_readiness_checks" WHERE "session_id" IS NULL;
--> statement-breakpoint
-- Attach orphan feedback notes to default demo session when safe
UPDATE "demo_feedback_notes"
SET "session_id" = (
  SELECT "id" FROM "demo_sessions"
  WHERE "session_key" = 'founder-demo-main'
  LIMIT 1
)
WHERE "session_id" IS NULL
  AND EXISTS (
    SELECT 1 FROM "demo_sessions"
    WHERE "session_key" = 'founder-demo-main'
  );
--> statement-breakpoint
DELETE FROM "demo_feedback_notes" WHERE "session_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "demo_readiness_checks" ALTER COLUMN "session_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "demo_feedback_notes" ALTER COLUMN "session_id" SET NOT NULL;
