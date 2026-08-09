# Vanta → Athlete Houze sender guide

## Status

- Athlete Houze receiver: implemented (`POST /api/app-reports`)
- Vanta server helper (copy into Vanta): `integrations/vanta-reporter/report-to-houze.ts`
- In-repo bridge import path: `src/lib/athlete-houze-bridge/report-to-houze.ts`
- Production label remains **Not connected** until live sender credentials, operator identity mapping, and a dual-source canary succeed
- End-to-end live wiring requires env vars on both deployments and a post-commit call site after Vanta persists analysis/session scores

## Environment (Vanta server only)

```env
ATHLETE_HOUZE_REPORT_URL=https://YOUR_HOUZE_HOST/api/app-reports
ATHLETE_HOUZE_REPORT_TOKEN=REPLACE_WITH_SHARED_TOKEN
# Preferred:
ATHLETE_HOUZE_REPORT_HMAC_SECRET=REPLACE_WITH_HMAC_SECRET
```

Never expose these to `NEXT_PUBLIC_*` or browser code.

## When to send

Call `reportVantaEventToAthleteHouze` **only after** the Vanta DB write that owns the evidence has succeeded (assessment scored, session completed, form flagged, personal best recorded).

Do **not** send on partial uploads or uncommitted captures.

## Example

```ts
import { reportVantaEventToAthleteHouze } from "@/lib/athlete-houze-bridge/report-to-houze";

await reportVantaEventToAthleteHouze({
  eventType: "performance.assessment.completed",
  vantaAthleteId: athleteId,
  canonicalAthleteId: linkedHouzeAthleteId, // optional if mapping already exists
  occurredAt: new Date().toISOString(),
  summary: "Assessment completed",
  metrics: { overallScore: score },
  measurements: [{ name: "overallScore", value: score, unit: "score" }],
  sourceReferences: [{ type: "vanta_analysis", id: analysisId }],
  idempotencyKey: `assessment:${analysisId}`,
  environment: "production",
});
```

## Identity

- Always send stable `externalAthleteId` (= Vanta athlete id)
- Include canonical `athleteId` only when known from an operator-linked mapping
- Never merge athletes by display name

## Operator sync check

Houze dashboard `/dashboard/intelligence` shows last successful Vanta sync. Delivery logs must omit tokens and unnecessary PII.
