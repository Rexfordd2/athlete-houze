# NIL Roster → Athlete Houze sender guide

Production source repository: `Rexfordd2/nil-biz-matcher` (Athlete Ledger).
Houze receiver: `POST /api/app-reports` on **athletehouze.com only**.
`beta.athletehouze.com` stays frozen. Do not point this integration at beta.

## Two enrollment paths (do not collapse them)

| Path | Purpose | Marks Connected? |
|------|---------|------------------|
| Synthetic canary | Operator `app_metadata` flags + `nil-canary-*` external id | **No** |
| Consented production | Pairing code + signed-in owned Ledger account | Only after an owned `nil.opportunity.updated` delivery |

Keep the canary path. Do not remove `app_metadata` checks, relabel canary as real, or use hardcoded `support_team` for production sharing.

## Receiver-ready contract

Use `sourceApp` / `sourceSystem`: `nil_roster`. Start with:

- `nil.opportunity.updated`

Expand to profile, portfolio/achievement, and readiness only when a real owned source record and consent exist.

Canonical aliases (`sourceSystem`, `receivedAt`, `evidencePayload`, `consentScope`) are accepted. They are not a new API.

## Event identity

Hash **stable record id + immutable sourceRevision**. Do not hash only opportunity/status/category — that suppresses a later legitimate return to an earlier status (A→B→A).

Retries of the same revision must reuse `eventId` and `idempotencyKey`. Distinct revisions stay distinct.

Delayed/out-of-order events are stored. The current Passport view uses `occurredAt`, not arrival order.

## Environment (NIL Roster / Athlete Ledger **production** project only)

Production Vercel project: `athlete-ledger` (`prj_h2A1iIMWow5RMu3qTPyrR9NTnZEy`).
Secondary project `athlete-ledger-beta` (`prj_WTkyOHR07dtGS1TOIlk94WoBNmfK`) shares the GitHub repo. **Do not set Houze secrets on beta.**

```env
ATHLETE_HOUZE_REPORT_URL=https://athletehouze.com/api/app-reports
ATHLETE_HOUZE_REPORT_HMAC_SECRET=REPLACE_WITH_HMAC_SECRET
ATHLETE_HOUZE_REPORTING_MODE=off
# canary keeps the existing synthetic path:
# ATHLETE_HOUZE_REPORTING_MODE=canary
# ATHLETE_HOUZE_REPORT_CANARY_EXTERNAL_ID=nil-canary-0001
# production enrollment (separate):
# ATHLETE_HOUZE_REPORTING_MODE=enrolled
ATHLETE_HOUZE_ALLOWED_PROJECT_ID=prj_h2A1iIMWow5RMu3qTPyrR9NTnZEy
```

Never prefix these with `VITE_` / `NEXT_PUBLIC_`.

Optional Houze-side scoped secrets:

```env
APP_REPORT_TOKEN_NIL_ROSTER=
APP_REPORT_HMAC_SECRET_NIL_ROSTER=
```

Shared `APP_REPORT_TOKEN` / `APP_REPORT_HMAC_SECRET` still authenticate canary senders that omit `X-AH-Source`.

## Ownership

1. Clerk-owned Houze athlete creates a pairing code (`AHNR-…`).
2. NIL Roster server redeems it with the signed-in Ledger user id.
3. A claimed Houze `athleteId` is not ownership proof.
4. Canary external ids cannot redeem production pairing.

## Privacy

Private deal amounts, contracts, and business contacts never enter public Passports or college drafts. Opportunity activity is not athletic merit and is not guaranteed earnings.

## Copy-paste test (fixture only)

```bash
curl -sS -X POST "$ATHLETE_HOUZE_URL/api/app-reports" \
  -H "Authorization: Bearer REPLACE_WITH_APP_REPORT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "schemaVersion": "1.0.0",
    "eventId": "nil-evt-manual-001",
    "eventType": "nil.opportunity.updated",
    "sourceApp": "nil_roster",
    "sourceEnvironment": "local",
    "externalAthleteId": "nil-athlete-demo-1",
    "occurredAt": "2026-08-06T17:05:00.000Z",
    "reportedAt": "2026-08-06T17:05:01.000Z",
    "idempotencyKey": "nil:manual:001:rev-001",
    "payload": {
      "title": "Manual NIL opportunity test",
      "summary": "Fixture-style test — not a live deal. Not athletic merit and not guaranteed earnings.",
      "metrics": { "status": "idea", "category": "local_brand_deal" },
      "attributes": { "sourceRevision": "rev-001" }
    },
    "units": {},
    "provenance": { "sourceReferences": [{ "type": "manual_test", "id": "nil-1" }], "sourceRecordId": "opp-manual-1" },
    "confidence": { "dataQuality": "medium" },
    "consent": { "sharingScope": "restricted" }
  }'
```

A 202 with `identityStatus: unresolved` is accepted ingestion, not Connected.
