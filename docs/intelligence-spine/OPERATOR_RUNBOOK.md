# Intelligence Spine — operator runbook

## Pre-flight

1. Apply migration `0020_intelligence_spine` (`npm run db:migrate`).
2. Set server secrets (never commit):
   - `APP_REPORT_TOKEN`
   - `APP_REPORT_HMAC_SECRET` (preferred)
   - `APP_REPORT_ALLOWED_ORIGINS` (comma-separated, if browser callers exist)
3. Confirm `GET /api/integrations/contract` returns schema `1.0.0`.
4. Confirm `POST /api/app-reports` without auth returns `401`/`503`, not `200`.

## Link identities

Insert or use claimed `athleteId` in reports:

```sql
-- Example only — use operator tooling in production
INSERT INTO athlete_external_identities (athlete_id, source_app, external_athlete_id, status, linked_by)
VALUES ('CANONICAL-UUID', 'vanta', 'VANTA-ATHLETE-ID', 'linked', 'operator');
```

Unresolved reports land with `identity_status=unresolved` and appear in `app_report_audit_events`.

## Monitor

- Table `app_report_audit_events` outcomes: `accepted`, `rejected`, `duplicated`, `unresolved`, `conflict`
- Dashboard `/dashboard/intelligence` sync cards for Vanta / NIL Roster freshness

## Secret rotation

1. Generate new token/HMAC secret.
2. Deploy Houze with **both** old and new accepted only if dual-token support is added; currently single `APP_REPORT_TOKEN` — coordinate cutover:
   - Update Houze env first to new token **after** senders are ready, or
   - Update senders and Houze in the same maintenance window.
3. Revoke old secret from all sender apps.
4. Record rotation in `docs/SECRET_ROTATION_NOTICE.md`.

## Rollback

See [ROLLBACK.md](./ROLLBACK.md).
