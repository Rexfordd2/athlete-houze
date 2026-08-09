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

## Incident playbooks

### Source outage
1. Confirm `GET /api/healthz` and `GET /api/integrations/contract`.
2. Dashboard source cards should show **Not connected** or stale — never fabricate evidence.
3. Keep Recruiting Board and session tools available.
4. After recovery, re-run synthetic canary before claiming Connected.

### Invalid signature / expired timestamp
- Expect `401` with audit `AUTH_INVALID` or `AUTH_REPLAY`.
- Rotate only after verifying sender clock skew and HMAC secret match.
- Do not log raw bodies or tokens.

### Schema mismatch
- Expect `400` `VALIDATION_FAILED` or `UNSUPPORTED_SCHEMA_VERSION`.
- Keep receiver fail-closed; do not widen schema silently in production.

### Duplicate event
- Expect `200` with `duplicate: true`.
- Confirm no second `app_reports` row and Momentum score unchanged.

### Identity mismatch / unknown mapping
- Event lands `quarantined_identity_*` with `identity_status` unresolved/conflict.
- Operator links via `athlete_external_identities` only — never fuzzy name/email/phone merge.
- Reprocess only after explicit mapping.

### Projection failure
- Authenticated Intelligence returns controlled error / 503 when schema is not ready.
- Inspect privacy-safe counters via `getIntelligenceMetricsSnapshot()` in operator tooling — never dump payloads.

### Cross-athlete access concern
1. Treat as privacy incident until proven otherwise.
2. Verify ownership relationships and revoke stale links.
3. Confirm existence-hiding 404 for unauthorized athlete IDs.
4. Preserve audit rows; do not export private athlete content into tickets.

### Privacy incident
1. Disable ingest by clearing `APP_REPORT_TOKEN` / HMAC secret (fail-closed 401).
2. Preserve logs that contain only codes/request IDs.
3. Follow `docs/DATA_RETENTION_AND_DELETION.md` and legal counsel before deletion.

### Feature-flag shutdown
- Private profile / upload / share / outreach flags remain fail-closed unless exact `"true"`.
- Clearing ingest secrets stops new evidence without deleting historical rows.

### Integration credential rotation
See Secret rotation above. Coordinate Vanta and NILRoster senders in one window.

### Production migration checkpoint
Migrations `0015`–`0020` are **not** authorized by this runbook alone. See
`docs/MIGRATION_READINESS_0015_0020.md`. Do not apply to production without explicit founder approval.

## Rollback

See [ROLLBACK.md](./ROLLBACK.md).
