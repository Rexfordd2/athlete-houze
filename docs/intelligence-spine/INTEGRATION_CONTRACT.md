# Integration contract (schemaVersion 1.0.0)

Canonical live document: `GET /api/integrations/contract`

## Canonical evidence fields

Callers may send either the storage names or the canonical aliases. Aliases are
normalized before validation:

| Canonical | Storage / wire |
|-----------|----------------|
| `sourceSystem` | `sourceApp` |
| `canonicalAthleteId` | `athleteId` |
| `receivedAt` | `reportedAt` |
| `evidencePayload` | `payload` |
| `consentScope` | `consent.sharingScope` |
| `sourceRecordId` | stored on `provenance.sourceRecordId` |
| `correlationId` | stored on `provenance.correlationId` |
| `evidenceCategory` | stored on `provenance.evidenceCategory` |
| `verificationStatus` | stored on `provenance.verificationStatus` |

Identity resolution uses a stable external id + operator mapping only.
Fuzzy matching on name, school, email, phone, or social handles is **disabled**.

## Required fields

| Field | Type | Notes |
|-------|------|-------|
| `schemaVersion` | `"1.0.0"` | Unsupported versions rejected |
| `eventId` | string 8–120 | Unique per `sourceApp` |
| `eventType` | enum | Must match `sourceApp` taxonomy |
| `sourceApp` | `vanta` \| `nil_roster` \| `athlete_houze` \| `gamespeed` | Unknown apps rejected |
| `sourceEnvironment` | `local`\|`test`\|`staging`\|`preview`\|`production` | |
| `externalAthleteId` | string | Source-app athlete id |
| `occurredAt` | ISO-8601 | |
| `reportedAt` | ISO-8601 | Must not precede event by negative skew beyond 60s |
| `idempotencyKey` | string 8–200 | Unique per `sourceApp` — retries are safe |
| `payload` | object | Structured; free text sanitized |

Optional: `athleteId` (canonical UUID), `units`, `provenance`, `confidence`, `consent`,
plus canonical aliases above.

## Auth

1. **Bearer:** `Authorization: Bearer <APP_REPORT_TOKEN>` (constant-time compare)
2. **HMAC (preferred):**  
   - `X-AH-Timestamp: <unix-seconds>`  
   - `X-AH-Signature: sha256=<hex>` over `${timestamp}.${rawBody}`  
   - Replay window: 300 seconds
3. **GameSpeed source scope:** `X-AH-Source: gamespeed` plus `APP_REPORT_TOKEN_GAMESPEED` / `APP_REPORT_HMAC_SECRET_GAMESPEED`. Shared Vanta/NIL credentials never authenticate `sourceApp=gamespeed`.

Never put tokens in client bundles, fixtures, or error responses.
Never treat a claimed Houze `athleteId` as ownership proof.

## Limits

- Max body: 64 KB
- Rate limit: `APP_REPORT_RATE_LIMIT` / window (default 60/min per IP)
- Origin allowlist when browser `Origin` present: `APP_REPORT_ALLOWED_ORIGINS`

## Idempotency

Duplicates on `(sourceApp, idempotencyKey)` or `(sourceApp, eventId)` return `200` with `duplicate: true` and do not double-count.

## Copy-paste test (placeholders only)

```bash
curl -sS -X POST "$ATHLETE_HOUZE_URL/api/app-reports" \
  -H "Authorization: Bearer REPLACE_WITH_APP_REPORT_TOKEN" \
  -H "Content-Type: application/json" \
  -d @- <<'EOF'
{
  "schemaVersion": "1.0.0",
  "eventId": "vanta-evt-manual-001",
  "eventType": "performance.assessment.completed",
  "sourceApp": "vanta",
  "sourceEnvironment": "local",
  "externalAthleteId": "vanta-athlete-demo-1",
  "athleteId": "00000000-0000-4000-8000-000000000001",
  "occurredAt": "2026-08-06T17:00:00.000Z",
  "reportedAt": "2026-08-06T17:00:01.000Z",
  "idempotencyKey": "vanta:manual:001",
  "payload": {
    "title": "Manual test assessment",
    "summary": "Fixture-style test — not live production data",
    "metrics": { "overallScore": 78 },
    "measurements": [
      { "name": "overallScore", "value": 78, "unit": "score" }
    ]
  },
  "units": { "overallScore": "score" },
  "provenance": {
    "sourceReferences": [{ "type": "manual_test", "id": "1" }]
  },
  "confidence": { "dataQuality": "medium", "score": 0.7 },
  "consent": { "sharingScope": "support_team" }
}
EOF
```
