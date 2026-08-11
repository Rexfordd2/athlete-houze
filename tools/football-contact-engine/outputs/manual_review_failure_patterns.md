# Manual Review Failure Patterns

Source: `athlete_manual_review_targets.csv`
Unique organizations analyzed: **1**

## Failure type distribution

| Failure type | Count | % |
|---|---:|---:|
| already_resolved | 1 | 100.0% |

## Top recommended actions

- **skip**: 1

## Next steps

1. Run `python run.py --resolve-manual-review` for automated resolution
2. Orgs with `source exists but not crawled` — highest conversion potential
3. Orgs with `general_league_page_only` — need team-site discovery
4. Orgs with `robots blocked` — try alternate official URLs or manual seed
