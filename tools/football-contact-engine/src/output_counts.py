"""RC-7C: Report row counts for key engine outputs."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from .config import (
    OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS,
    OUTPUT_ATHLETE_OUTREACH_DRAFTS,
    OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_GOOGLE_VERIFIED_CONTACTS,
    OUTPUT_NIL_CONTACTS,
    OUTPUTS_DIR,
    ensure_dirs,
)
from .output_protection import count_csv_rows, latest_backup_path

OUTPUT_COUNT_TARGETS: tuple[tuple[str, Path], ...] = (
    ("contact_lake_all_contacts.csv", OUTPUT_CONTACT_LAKE_ALL_CONTACTS),
    ("contact_lake_deduped.csv", OUTPUT_CONTACT_LAKE_DEDUPED),
    ("contact_lake_all_organizations.csv", OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS),
    ("contact_lake_all_opportunities.csv", OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES),
    ("athlete_ready_verified_contacts.csv", OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS),
    ("athlete_ready_best_contact_paths.csv", OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS),
    ("athlete_best_25_targets.csv", OUTPUT_ATHLETE_BEST_25_TARGETS),
    ("athlete_additional_75_targets.csv", OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS),
    ("athlete_outreach_drafts.csv", OUTPUT_ATHLETE_OUTREACH_DRAFTS),
    ("athlete_manual_review_targets.csv", OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS),
    ("google_sheets_verified_contacts.csv", OUTPUT_GOOGLE_VERIFIED_CONTACTS),
    ("nil_roster_football_contacts.csv", OUTPUT_NIL_CONTACTS),
)


def collect_output_counts() -> dict[str, int | str]:
    from .config import OUTPUT_REBUILD_CHECKPOINTS_DIR

    counts: dict[str, int | str] = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    for name, path in OUTPUT_COUNT_TARGETS:
        counts[name] = count_csv_rows(path)
    checkpoint_dir = OUTPUT_REBUILD_CHECKPOINTS_DIR
    counts["checkpoints_count"] = (
        len(list(checkpoint_dir.glob("contact_lake_rebuild_batch_*.csv")))
        if checkpoint_dir.exists()
        else 0
    )
    counts["latest_backup_path"] = latest_backup_path()
    return counts


def write_output_counts() -> dict[str, int | str]:
    ensure_dirs()
    counts = collect_output_counts()

    json_path = OUTPUTS_DIR / "output_counts.json"
    json_path.write_text(json.dumps(counts, indent=2) + "\n", encoding="utf-8")

    lines = [
        "# Output Counts (RC-7D)",
        "",
        f"Generated: {counts['generated_at']}",
        "",
        "| File | Rows |",
        "|------|-----:|",
    ]
    for name, _path in OUTPUT_COUNT_TARGETS:
        lines.append(f"| `{name}` | **{counts[name]}** |")
    lines.extend([
        "",
        f"- **checkpoints_count**: {counts['checkpoints_count']}",
        f"- **latest_backup_path**: `{counts['latest_backup_path']}`",
        "",
        "> Row counts exclude CSV header rows.",
        "",
    ])
    md_path = OUTPUTS_DIR / "output_counts.md"
    md_path.write_text("\n".join(lines), encoding="utf-8")

    for name, _path in OUTPUT_COUNT_TARGETS:
        print(f"{name}: {counts[name]}")
    print(f"checkpoints_count: {counts['checkpoints_count']}")
    print(f"latest_backup_path: {counts['latest_backup_path']}")

    return counts
