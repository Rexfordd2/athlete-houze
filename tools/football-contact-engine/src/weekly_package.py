"""RC-7B: Build weekly athlete workflow package."""

from __future__ import annotations

import shutil
from pathlib import Path

from .config import (
    OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS,
    OUTPUT_ATHLETE_MISSING_PROOF,
    OUTPUT_ATHLETE_OUTREACH_DRAFTS,
    OUTPUT_ATHLETE_PATHWAY_SUMMARY,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_TARGET_EXPANSION_REPORT,
    OUTPUT_WEEKLY_PACKAGE_DIR,
    ensure_dirs,
)
from .csv_io import URGENT_PARENT_COACH_SUMMARY_FIELDS, read_csv, write_csv

PACKAGE_FILES = {
    "best_25_targets.csv": OUTPUT_ATHLETE_BEST_25_TARGETS,
    "additional_75_targets.csv": OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    "outreach_drafts.csv": OUTPUT_ATHLETE_OUTREACH_DRAFTS,
    "missing_proof.csv": OUTPUT_ATHLETE_MISSING_PROOF,
    "pathway_summary.csv": OUTPUT_ATHLETE_PATHWAY_SUMMARY,
    "manual_review_targets.csv": OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS,
    "verified_contacts_reference.csv": OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    "target_expansion_report.md": OUTPUT_TARGET_EXPANSION_REPORT,
}


def _build_parent_coach_summary() -> list[dict[str, str]]:
    pathway = read_csv(OUTPUT_ATHLETE_PATHWAY_SUMMARY)
    best = read_csv(OUTPUT_ATHLETE_BEST_25_TARGETS)
    manual = read_csv(OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS)
    summaries: list[dict[str, str]] = []

    athlete_ids = {r.get("athlete_id", "") for r in pathway} | {r.get("athlete_id", "") for r in best}
    for aid in sorted(aid for aid in athlete_ids if aid):
        ps = next((r for r in pathway if r.get("athlete_id") == aid), {})
        best_n = sum(1 for r in best if r.get("athlete_id") == aid)
        manual_n = sum(1 for r in manual if r.get("athlete_id") == aid)
        fallback_n = int(ps.get("fallback_count", "0") or 0)
        total = best_n + int(ps.get("additional_75_count", "0") or 0)
        summaries.append({
            "athlete_id": aid,
            "summary_line": f"{total} pathway targets ({best_n} best) — verify sources before outreach",
            "target_count": str(total),
            "verified_count": str(max(0, total - fallback_n - manual_n)),
            "fallback_count": str(fallback_n),
            "manual_review_count": str(manual_n),
            "missing_proof_summary": ps.get("proof_gaps", "None flagged"),
            "week_plan": "Verify sources → personalize drafts → manual send only → follow up in 7 days",
        })
    return summaries


def build_weekly_package() -> dict[str, int]:
    """Copy athlete-ready exports into weekly package folder."""
    ensure_dirs()
    OUTPUT_WEEKLY_PACKAGE_DIR.mkdir(parents=True, exist_ok=True)

    copied = 0
    for dest_name, src_path in PACKAGE_FILES.items():
        dest = OUTPUT_WEEKLY_PACKAGE_DIR / dest_name
        if src_path.exists():
            shutil.copy2(src_path, dest)
            copied += 1
        else:
            dest.write_text("", encoding="utf-8")

    parent_summary = _build_parent_coach_summary()
    write_csv(
        OUTPUT_WEEKLY_PACKAGE_DIR / "parent_coach_summary.csv",
        parent_summary,
        URGENT_PARENT_COACH_SUMMARY_FIELDS,
    )

    readme = OUTPUT_WEEKLY_PACKAGE_DIR / "README_WEEKLY_USE.md"
    readme.write_text(_readme_text(), encoding="utf-8")

    return {"files_copied": copied, "parent_summaries": len(parent_summary)}


def _readme_text() -> str:
    return """# Athlete Weekly Package — RC-8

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
"""
