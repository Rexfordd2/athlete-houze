-- Rolls back 0043_partner_consent_grants.sql.
-- Drops the consent table only. Athlete identities, reports, and audit rows stay.

DROP INDEX IF EXISTS "partner_consent_grants_current_idx";
DROP INDEX IF EXISTS "partner_consent_grants_one_active_uidx";
DROP INDEX IF EXISTS "partner_consent_grants_athlete_source_version_uidx";
DROP TABLE IF EXISTS "partner_consent_grants";
