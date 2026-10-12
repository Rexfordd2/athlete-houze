# NIL Roster / Athlete Ledger patch (reconciled 2026-10-09)

This directory is the **single source of truth** for applying Athlete Houze enrollment onto `Rexfordd2/nil-biz-matcher`.

It reconciles:
- PR #10 — opportunity `sourceRevision` / A→B→A event identity
- PR #11 — preview-safe authenticated pairing (`athleteConsent` + `connectCode`, origin allowlist, non-production assertion, HMAC complete-link)
- Prior ledger-patch — durable `athlete_houze_enrollments`, delivery outbox, status/disconnect/reconcile, enrolled reporter mode

## Apply

From the `nil-biz-matcher` repo root (on a branch based on `feat/verified-nil-athlete-pairing-preview-20261009` or `main` with those commits):

```bash
rsync -a /path/to/athlete-houze/integrations/nil-roster-reporter/ledger-patch/ ./
# Keep ESM `.js` suffixes on api/_lib relative imports for Vercel Node 24.
npm test
npm run verify:lint
npm run build:public
```

Then:
1. Apply `supabase/migrations/20260910_athlete_houze_enrollment_outbox.sql` on a **disposable** Supabase project (never `duuvyyvfqbzozuhzlbek`).
2. Set Houze secrets **only** on Vercel `athlete-ledger` (`prj_h2A1iIMWow5RMu3qTPyrR9NTnZEy`) for enrolled mode.
3. For preview pairing proof, set preview-only `ATHLETE_HOUZE_PAIRING_*`, `NIL_ROSTER_PREVIEW_*`, and `NIL_ROSTER_PREVIEW_DATABASE_ASSERTION=confirmed_non_production` with independent Supabase URL/anon key (rebuild required for `VITE_*`).

## Contract

- `POST /api/integrations/athlete-houze/connect` body keys exactly: `athleteConsent`, `connectCode`
- `externalAthleteId` is always the verified GoTrue user id
- Successful responses set `premiumAccessActive: false`
- Canary reporting remains separate from production enrollment
- Event identity uses `sourceRevision` so retries dedupe and A→B→A stays distinct

## Push note

The Cursor Cloud Agent currently has **pull-only** access to `Rexfordd2/nil-biz-matcher` (HTTP 403 on push). Apply this patch from a machine/account with write access and open/update the PR from there.
