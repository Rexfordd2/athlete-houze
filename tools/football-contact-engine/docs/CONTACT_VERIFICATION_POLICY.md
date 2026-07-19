# Contact Verification Policy

Athlete Houze **Football Contact Verification Engine** treats every public contact as provisional until verified against an official source page.

## Why contacts expire

- Coaching staffs change every season.
- Athletics sites move URLs or redesign staff pages.
- Registration and tryout windows open and close.
- Emails listed on old pages may no longer be public or monitored.

Stale contacts mislead urgent athletes. We mark them **stale** instead of presenting them as ready.

## Verification statuses

| Status | Meaning | Athlete use |
|--------|---------|-------------|
| `verified_current` | Official source reachable; role relevant; seen within 30 days | Allowed with source check |
| `verified_recent` | Official source; seen within 90 days | Allowed with source check |
| `needs_recheck` | Official source; older than 90 days | Verify before outreach |
| `fallback_only` | Generic athletics / staff directory / contact form | Only if no better path |
| `manual_review` | Blocked parser, unclear page, JS-only failure | Not on urgent board |
| `stale` | Source failed or contact no longer on page | Never recommended |
| `do_not_use` | Private data, fictional sample, no source | Never shown |

## Rules

- No invented real emails.
- No source URL → not athlete-use allowed.
- No bulk outreach or automatic sending.
- Source snapshots store page hash and excerpt — not full HTML by default.

## Re-verification

```bash
python run.py --reverify-contacts --input-csv outputs/football_contacts.csv
```

Outputs: `verified_contacts.csv`, `stale_contacts.csv`, `contact_reverification_log.csv`, `manual_review.csv`.
