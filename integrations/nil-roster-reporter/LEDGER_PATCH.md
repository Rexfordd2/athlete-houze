# NIL Roster / Athlete Ledger patch (Prompt 4)

This directory is a complete apply-able copy of the Athlete Ledger (`Rexfordd2/nil-biz-matcher`) changes for consented Athlete Houze enrollment.

The Cloud Agent **cannot push** to `Rexfordd2/nil-biz-matcher` (GitHub App has pull-only). Apply these files onto `main` of that repository, or open a PR from a fork with write access.

## What this adds

- Keeps the synthetic canary path (`app_metadata.workflow_cloud_persistence_canary`, `synthetic_test_data`, `nil-canary-*`).
- Adds a **separate** consented production path: pairing code `AHNR-XXXX-XXXX` redeemed by the signed-in owned Ledger user id.
- Durable outbox (`athlete_houze_delivery_outbox`) so retries survive beyond four in-request attempts.
- Event identity is `nil.opportunity.updated|sourceRecordId|sourceRevision` so retries dedupe and A→B→A stays distinct.
- Fail-closed on `athlete-ledger-beta` (`prj_WTkyOHR07dtGS1TOIlk94WoBNmfK`). Houze URL must be `https://athletehouze.com/api/app-reports`. `beta.athletehouze.com` is not allowed.

## Apply

From the `nil-biz-matcher` repo root:

```bash
rsync -a integrations/nil-roster-reporter/ledger-patch/ ./
# if applying from this athlete-houze checkout:
# rsync -a /path/to/athlete-houze/integrations/nil-roster-reporter/ledger-patch/ ./
npm test
```

Then:

1. Apply `supabase/migrations/20260910_athlete_houze_enrollment_outbox.sql` on the Ledger production Supabase project.
2. Set Houze secrets **only** on Vercel project `athlete-ledger` (`prj_h2A1iIMWow5RMu3qTPyrR9NTnZEy`):
   - `ATHLETE_HOUZE_REPORT_URL=https://athletehouze.com/api/app-reports`
   - `ATHLETE_HOUZE_REPORT_HMAC_SECRET` (matches Houze `APP_REPORT_HMAC_SECRET` or `APP_REPORT_HMAC_SECRET_NIL_ROSTER`)
   - `ATHLETE_HOUZE_REPORTING_MODE=enrolled`
   - `ATHLETE_HOUZE_ALLOWED_PROJECT_ID=prj_h2A1iIMWow5RMu3qTPyrR9NTnZEy`
   - Keep `ATHLETE_HOUZE_REPORT_CANARY_EXTERNAL_ID` if synthetic canary testing should remain available.
3. Do not set those secrets on `athlete-ledger-beta`.
4. Do not point the reporter at `beta.athletehouze.com`.

CONNECTED on Athlete Houze is still **Not connected** until production enrollment and an owned `nil.opportunity.updated` delivery succeed. Canary-only is insufficient.
