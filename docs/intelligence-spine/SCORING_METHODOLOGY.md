# Momentum scoring methodology (Intelligence Spine)

Deterministic only. AI does not calculate or overwrite these scores.

## Dimensions & default weights

| Dimension | Weight | Sufficient when |
|-----------|--------|-----------------|
| performance | 0.30 | ≥1 Vanta performance event |
| consistency | 0.20 | ≥2 `performance.training_session.completed` |
| opportunity | 0.25 | ≥1 NIL recruiting/NIL opportunity event |
| profile_brand | 0.15 | ≥1 NIL profile/portfolio/brand event |
| data_sufficiency | 0.10 | ≥1 linked report |

Weights are configurable in code (`DEFAULT_MOMENTUM_WEIGHTS`).

## Insufficient data

If a dimension lacks evidence, status is `insufficient_data` with `score: null`.  
**Missing data is never converted to zero.**

Overall score publishes only when a core dimension (performance **or** opportunity) is scored and at least two dimensions are scored. Overall is a **weighted average of scored dimensions only**.

## Freshness

Events older than `freshnessDays` (default 28) contribute with decay factors (1.0 → 0.75 → 0.4 → 0.15). Decay is applied to evidence contribution, not invented baseline scores.

## Reason codes & evidence

Each dimension returns `reasonCodes`, `evidenceEventIds`, and `drivers` (what increased/decreased the contribution).

## Regression fixtures

See `src/lib/intelligence-spine/intelligence-spine.test.ts` and `fixtures.ts` (labeled DEMO FIXTURE).
