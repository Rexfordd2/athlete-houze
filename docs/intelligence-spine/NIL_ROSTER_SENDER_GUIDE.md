# NIL Roster → Athlete Houze sender guide

## Repository reality

There is **no standalone GitHub repo named “NIL Roster”** on this workstation. Closest product surfaces:

| Path | Role |
|------|------|
| `Desktop/Monster Collective` | Athlete profile / recruiting identity product (closest to NILRoster) |
| `Desktop/NIL BASE` | Advisor-side NIL deal workflow |
| `Desktop/NIL Monster` | Kickstart / orchestrator materials |

True end-to-end NIL Roster → Houze integration remains **blocked** until the production NIL Roster service is identified and the sender is deployed there.

## Receiver-ready contract

Use `sourceApp: "nil_roster"` with event types:

- `athlete.profile.updated`
- `recruiting.achievement.added`
- `recruiting.interest.updated`
- `portfolio.asset.added`
- `brand.metric.updated`
- `nil.opportunity.updated`
- `nil.readiness.updated`

Reference sender module (copy into the NIL Roster service):

`integrations/nil-roster-reporter/report-to-houze.ts`

## Environment (NIL Roster server only)

```env
ATHLETE_HOUZE_REPORT_URL=https://YOUR_HOUZE_HOST/api/app-reports
ATHLETE_HOUZE_REPORT_TOKEN=REPLACE_WITH_SHARED_TOKEN
ATHLETE_HOUZE_REPORT_HMAC_SECRET=REPLACE_WITH_HMAC_SECRET
```

## Copy-paste test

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
    "athleteId": "00000000-0000-4000-8000-000000000001",
    "occurredAt": "2026-08-06T17:05:00.000Z",
    "reportedAt": "2026-08-06T17:05:01.000Z",
    "idempotencyKey": "nil:manual:001",
    "payload": {
      "title": "Manual NIL opportunity test",
      "summary": "Fixture-style test — not a live deal",
      "metrics": { "readinessScore": 62 }
    },
    "units": {},
    "provenance": { "sourceReferences": [{ "type": "manual_test", "id": "nil-1" }] },
    "confidence": { "dataQuality": "medium" },
    "consent": { "sharingScope": "restricted" }
  }'
```

## Identity

Do not merge by name. Link via operator-approved `athlete_external_identities` or by including a known canonical `athleteId`.
