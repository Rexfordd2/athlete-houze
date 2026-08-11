# Football Contact Verification Engine

**Internal technical name:** football-contact-engine  
**Customer-facing names:** Verified Public Football Contacts · Football Opportunity Graph · Recruiter Contact Engine · Contact Verification Status · Best Available Contact Path · Athlete Recruiting Action Board

Verification-first recruiting contact engine for current athletes. Quality over quantity — no bulk outreach, no auto-send.

## First command for current athletes

```bash
cd tools/football-contact-engine
python run.py --urgent-athlete-pass --athlete-csv data/current_athlete_targets_template.csv --max-targets 25
```

## Quick start

```bash
cd tools/football-contact-engine
python -m pip install -r requirements.txt
python run.py --write-verified-starter-pack
python run.py --reverify-contacts --input-csv outputs/football_contacts.csv
python run.py --export-google-sheets
python run.py --export-nil-roster
```

## Commands

| Command | Description |
|---------|-------------|
| `python run.py --print-source-registry` | Print source registry |
| `python run.py --build-source-registry` | Build `data/source_registry.csv` |
| `python run.py --build-seeds --scope all --max-sources 10` | Discover seed organizations |
| `python run.py --crawl-contacts --input-csv outputs/discovered_organizations.csv --render-js` | Crawl contact pages |
| `python run.py --write-verified-starter-pack` | Write verified starter pack (offline) |
| `python run.py --reverify-contacts --input-csv outputs/football_contacts.csv` | Re-fetch sources and update verification status |
| `python run.py --build-athlete-target-board --athlete-csv data/current_athlete_targets_template.csv` | Build athlete target board |
| `python run.py --urgent-athlete-pass --athlete-csv data/current_athlete_targets_template.csv --max-targets 25` | Urgent quality-first athlete pass |
| `python run.py --search-enrich --input-csv outputs/manual_review.csv --provider bing` | Search enrichment |
| `python run.py --export-nil-roster` | NIL Roster CSV export |
| `python run.py --export-google-sheets` | Google Sheets CSV export |
| `python run.py --starter-run` | Full local starter run |
| `python run.py --live-run --scope all --render-js --delay 2` | Coverage pass 1 live run |

## Outputs

All outputs write to `outputs/`:

- `discovered_organizations.csv`
- `football_contacts.csv`
- `football_opportunities.csv`
- `manual_review.csv`
- `run_log.csv`
- `source_coverage_summary.csv`
- `nil_roster_school_directory.csv`
- `nil_roster_football_contacts.csv`
- `google_sheets_contacts.csv`
- `google_sheets_opportunities.csv`
- `import_report.md`
- `football_opportunity_engine.zip`

## Next.js integration

The Next.js app consumes a **small static subset** from this tool. Full CSV import path:

`tools/football-contact-engine/outputs/`

## Safety

See `docs/PLAYER_OUTREACH_RULES.md`, `docs/PUBLIC_USE_POLICY.md`, and `docs/CONTACT_DATA_SAFETY.md`.

**No email is sent. Outreach is draft-only and human-reviewed.**
