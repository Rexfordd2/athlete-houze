-- Defensive rollback for 0039_research_saves_athlete_scope.
-- Not part of the drizzle journal. Do not run this against a database that
-- still has research saves or verification requests.
--
-- Refusal happens before any DROP. No row is deleted, updated, or truncated.

DO $$
DECLARE
  save_count bigint;
  request_count bigint;
BEGIN
  SELECT count(*) INTO save_count FROM college_universe_research_saves;
  SELECT count(*) INTO request_count FROM college_universe_verification_requests;
  IF save_count > 0 OR request_count > 0 THEN
    RAISE EXCEPTION '0039 rollback refused: % research saves and % verification requests would not survive dropping athlete scope',
      save_count, request_count
      USING ERRCODE = '55000';
  END IF;
END $$;

DROP INDEX IF EXISTS college_universe_research_saves_athlete_inst_uidx;
DROP INDEX IF EXISTS college_universe_research_saves_legacy_owner_inst_uidx;
DROP INDEX IF EXISTS college_universe_research_saves_athlete_idx;
DROP INDEX IF EXISTS college_universe_verification_athlete_open_uidx;
DROP INDEX IF EXISTS college_universe_verification_legacy_open_uidx;
DROP INDEX IF EXISTS college_universe_verification_requests_athlete_idx;

ALTER TABLE college_universe_research_saves
  DROP CONSTRAINT IF EXISTS college_universe_research_saves_athlete_fk;
ALTER TABLE college_universe_verification_requests
  DROP CONSTRAINT IF EXISTS college_universe_verification_requests_athlete_fk;

ALTER TABLE college_universe_research_saves DROP COLUMN IF EXISTS athlete_id;
ALTER TABLE college_universe_verification_requests DROP COLUMN IF EXISTS athlete_id;

CREATE UNIQUE INDEX IF NOT EXISTS college_universe_research_saves_owner_inst_uidx
  ON college_universe_research_saves (owner_subject, institution_public_key, list_kind);
