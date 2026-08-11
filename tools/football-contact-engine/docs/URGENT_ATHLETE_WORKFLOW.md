# Urgent Athlete Workflow

Use urgent mode when a **current athlete needs pathways this week** — quality over quantity.

## Command

```bash
cd tools/football-contact-engine
python run.py --urgent-athlete-pass --athlete-csv data/current_athlete_targets_template.csv --max-targets 25
```

## Input

Edit `data/current_athlete_targets_template.csv`:

- `athlete_id` (required)
- `position`, `grad_year`, `desired_levels`, `states_regions`, `football_type`, `urgency`
- Optional: `film_link_optional`, `profile_link_optional`
- **Do not** add private minor data, parent emails, or phone numbers.

## Outputs

| File | Purpose |
|------|---------|
| `urgent_athlete_board.csv` | 10–25 best target organizations |
| `urgent_verified_contacts.csv` | Best contact path per target |
| `urgent_outreach_drafts.csv` | Individual copy-only drafts |
| `urgent_parent_coach_summary.csv` | Shareable weekly summary |
| `urgent_manual_review.csv` | Rows needing human review (separate) |

## Weekly flow

1. Run urgent pass with athlete CSV.
2. Import `google_sheets_urgent_athlete_board.csv` into Google Sheets.
3. Athlete/parent verifies each source URL.
4. Personalize draft text; send manually if approved.
5. Follow up in 7 days — no bulk sends.

## What urgent mode excludes

- `stale` and `do_not_use` contacts
- Fictional sample rows
- `manual_review` from main board (written to review file instead)
