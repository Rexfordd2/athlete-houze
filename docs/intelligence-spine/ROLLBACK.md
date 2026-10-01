# Intelligence Spine — rollback

## Application

1. Stop accepting reports by unsetting `APP_REPORT_TOKEN` / `APP_REPORT_HMAC_SECRET` (ingest returns `AUTH_NOT_CONFIGURED`).
2. Optionally remove `/dashboard/intelligence` from nav (feature is additive; leaving the route is safe empty-state).
3. Revert code deploy to prior Worker/Sites release if needed.

## Database

Migration `0020_intelligence_spine` is additive (`CREATE TABLE IF NOT EXISTS` only).

**Do not** drop tables in production without an explicit data-retention decision. If rollback of schema is required after approval:

```sql
-- DESTRUCTIVE — operator approval required
-- DROP TABLE IF EXISTS intelligence_snapshots;
-- DROP TABLE IF EXISTS intelligence_briefs;
-- DROP TABLE IF EXISTS app_report_audit_events;
-- DROP TABLE IF EXISTS app_reports;
-- DROP TABLE IF EXISTS athlete_external_identities;
```

Existing Athlete Graph, Passport, Autopilot, and Recruiting Board tables are untouched by this migration.
