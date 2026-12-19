-- Rollback for 0043. Drops only the two new tables. Signals already written
-- to athlete_signals with source 'ext:%' stay; delete them separately if needed:
--   DELETE FROM athlete_signals WHERE source LIKE 'ext:%';
DROP TABLE IF EXISTS "external_import_batches";
DROP TABLE IF EXISTS "external_provider_connections";
