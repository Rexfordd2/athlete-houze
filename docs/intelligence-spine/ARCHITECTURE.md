# Intelligence Spine — Architecture

Athlete Houze is the canonical intelligence and coordination layer. Vanta supplies performance evidence; NIL Roster supplies opportunity evidence. Houze stores **raw reports** separately from **computed** Graph / Passport / Momentum / Autopilot / stakeholder briefs.

## Audit note (Phase 1)

Prior claims of a D1-backed `worker/athlete-houze-worker.mjs`, `drizzle/0000_athlete_houze_intelligence.sql`, and `src/lib/athlete-intelligence.ts` were **not present** in this repository. Production data plane remains **Neon Postgres + Drizzle** (migration `0020_intelligence_spine`). ChatGPT Sites / OpenNext Worker hosting is unchanged — no D1 binding was added.

## Data flow

```mermaid
flowchart LR
  Vanta -->|POST /api/app-reports| Ingest
  NIL[NIL Roster] -->|POST /api/app-reports| Ingest
  Ingest --> Raw[app_reports]
  Ingest --> Ident[athlete_external_identities]
  Raw --> Compute[Deterministic compute]
  Compute --> Graph
  Compute --> Passport
  Compute --> Momentum
  Compute --> Autopilot
  Compute --> Briefs[Stakeholder briefs]
  AI[Optional AI explainer] -.->|schema-validated| Briefs
```

## Authority rules

1. Deterministic computation owns scores and plans.
2. AI may explain; it may not invent measurements or overwrite scores.
3. Missing evidence ⇒ `insufficient_data` (never coerced to score `0`).
4. High-impact actions always require human approval (no auto outreach / deal accept).

## Surfaces

| Surface | Path |
|---------|------|
| Ingest | `POST /api/app-reports` |
| List (authz) | `GET /api/app-reports?athleteId=` |
| Bundle | `GET /api/athletes/:id/intelligence` |
| Contract | `GET /api/integrations/contract` |
| Dashboard | `/dashboard/intelligence` |

## Related docs

- [Integration contract](./INTEGRATION_CONTRACT.md)
- [Vanta sender guide](./VANTA_SENDER_GUIDE.md)
- [NIL Roster sender guide](./NIL_ROSTER_SENDER_GUIDE.md)
- [Scoring methodology](./SCORING_METHODOLOGY.md)
- [AI limitations](./AI_LIMITATIONS.md)
- [Operator runbook](./OPERATOR_RUNBOOK.md)
- [Rollback](./ROLLBACK.md)
