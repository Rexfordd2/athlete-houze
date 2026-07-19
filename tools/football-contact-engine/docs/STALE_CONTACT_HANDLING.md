# Stale Contact Handling

## When a contact becomes stale

- Source URL returns 404, 403, or redirects to unrelated content
- Contact name, title, or email no longer appears on the page
- Page shows previous-season or archived staff only
- Page language indicates former / alumni / past season
- Source domain no longer matches the organization
- No official source URL on file

## What we do

- Set `verification_status=stale` and `athlete_use_allowed=false`
- Record `stale_reason` on the row
- Write row to `stale_contacts.csv` during reverification
- **Do not delete** historical rows — mark them unusable

## Google Sheets / urgent board

- Stale rows are **excluded** from `google_sheets_verified_contacts.csv`
- Stale rows are **excluded** from urgent athlete boards
- NIL Roster export may include stale rows with `athlete_use_allowed=false` for audit

## Athlete-facing copy

Recruiter Map does not recommend stale contacts. UI shows verification badges and “Recheck needed” for aging paths.

## Re-check cadence

| Status | Recheck window |
|--------|----------------|
| verified_current | 30 days |
| verified_recent | 60 days |
| needs_recheck | 14 days |
| fallback_only | 45 days |

Run `--reverify-contacts` before high-stakes outreach weeks.
