-- Rollback for 0043_partner_consent_grants.sql.
-- Only valid before ANY consent is recorded. Revoked grants are history too.
-- Use one transaction plus an exclusive table lock to prevent a concurrent
-- grant from being added after the history check.
-- Rollback failure leaves the schema and stored history unchanged.

BEGIN;

LOCK TABLE "partner_consent_grants" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "partner_consent_grants" LIMIT 1) THEN
    RAISE EXCEPTION '0043 rollback refused: partner consent history exists; preserve grants and revocations';
  END IF;
END
$$;

DROP INDEX IF EXISTS "partner_consent_grants_current_idx";
DROP INDEX IF EXISTS "partner_consent_grants_one_active_uidx";
DROP INDEX IF EXISTS "partner_consent_grants_athlete_source_version_uidx";
DROP TABLE IF EXISTS "partner_consent_grants";

COMMIT;
