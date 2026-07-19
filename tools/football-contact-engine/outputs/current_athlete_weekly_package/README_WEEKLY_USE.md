# Athlete Weekly Package — RC-8

Use this folder for one athlete's weekly outreach planning. **No automatic sending.**

## Files

| File | Purpose |
|------|---------|
| `best_25_targets.csv` | Top 25 immediate-action verified contact paths |
| `additional_75_targets.csv` | Expanded pathways (nearby, adjacent level, national, alternatives) |
| `outreach_drafts.csv` | Draft-only email copy — personalize before use |
| `missing_proof.csv` | Profile gaps to close before outreach |
| `pathway_summary.csv` | Weekly pathway counts by type and expansion tier |
| `parent_coach_summary.csv` | Shareable summary for parent/coach review |
| `manual_review_targets.csv` | Orgs needing founder/operator verification |
| `verified_contacts_reference.csv` | Athlete-ready verified contacts reference |
| `target_expansion_report.md` | How targets were expanded across tiers |

## What each tier means

- **best 25** = immediate action — strongest exact/nearby fits
- **up to 75 additional** = expanded pathways when exact filters are narrow (safety filters may yield fewer)
- **fallback-only** = verify carefully — general path when no named contact exists
- **manual review** = human check required before recommending

## Weekly workflow

### Step 1: Copy athlete template
Copy `data/athletes/template_*.csv` to `data/athletes/your_athlete.csv` and fill recruiting context only (no private PII).

### Step 2: Generate opportunity map
```bash
cd tools/football-contact-engine
python run.py --build-athlete-opportunity-map --athlete-csv data/athletes/your_athlete.csv --max-targets 100 --include-fallbacks
```

### Step 3: Build weekly package
```bash
python run.py --build-weekly-package
```

### Step 4: Verify source URLs manually
Open each `best_contact_url` in `best_25_targets.csv`. Confirm the contact path is current on the official site.

### Step 5: Close proof gaps first
Review `missing_proof.csv`. Add film, GPA, or profile links before high-priority outreach.

### Step 6: Personalize drafts
Copy from `outreach_drafts.csv`. Edit subject and body with athlete-specific details. **Draft-only — no email is sent by Athlete Houze.**

### Step 7: Send manually only
Send from the athlete's own email. Individual outreach only. No bulk sending.

### Step 8: Re-run weekly
Re-run the opportunity map each week to refresh verification status and replace stale contacts.

## Safety rules

- Verify before use
- Fallback contacts are labeled fallback-only — not ideal fits
- Stale/do-not-use contacts are excluded from athlete-ready exports
- No private/minor/parent data collected
- No invented emails
- No guarantees on replies, offers, or roster spots
