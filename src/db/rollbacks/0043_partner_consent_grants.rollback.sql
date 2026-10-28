-- Rollback for 0043_partner_consent_grants.sql.
-- Only valid before ANY consent is recorded. Revoked grants are history too.
-- The history check, exclusive lock, and DROP stay in one statement so a
-- split runner cannot drop the table after the refusal.
-- Rollback failure leaves the schema and stored history unchanged.
-- Dropping history would let NIL Roster and Vanta look like consent was never recorded.
-- No row is deleted, updated, or truncated.

DO $$
DECLARE
  grant_count bigint;
BEGIN
  IF to_regclass('public.partner_consent_grants') IS NULL THEN
    RETURN;
  END IF;
  LOCK TABLE "partner_consent_grants" IN ACCESS EXCLUSIVE MODE;
  SELECT count(*) INTO grant_count FROM partner_consent_grants;
  IF grant_count > 0 THEN
    RAISE EXCEPTION '0043 rollback refused: % consent grant rows exist, including revoked grants',
      grant_count
      USING ERRCODE = '55000';
  END IF;
  DROP INDEX IF EXISTS "partner_consent_grants_current_idx";
  DROP INDEX IF EXISTS "partner_consent_grants_one_active_uidx";
  DROP INDEX IF EXISTS "partner_consent_grants_athlete_source_version_uidx";
  DROP TABLE IF EXISTS "partner_consent_grants";
END $$;
