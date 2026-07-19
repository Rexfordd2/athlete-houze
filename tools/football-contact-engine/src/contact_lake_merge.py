"""RC-7D Part 5: Merge rebuilt contact lake with existing verified contacts."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from .config import (
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_CONTACT_LAKE_DUPLICATES_REMOVED,
    OUTPUT_CONTACT_LAKE_MERGE_REPORT,
    OUTPUT_CONTACTS,
    OUTPUT_REBUILD_WORKING,
    OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS,
    OUTPUT_STARTER_PACK_CONTACTS,
    ensure_dirs,
)
from .contact_lake_quality import dedupe_contact_lake
from .csv_io import CONTACT_FIELDNAMES, read_csv
from .output_protection import backup_contact_lake_before_write, count_csv_rows


def merge_rebuilt_contact_lake() -> dict[str, int | str]:
    """Merge starter, rebuild working, verified, and manual-review contacts."""
    ensure_dirs()
    sources: list[tuple[str, list[dict[str, str]]]] = []

    for label, path in (
        ("starter_pack", OUTPUT_STARTER_PACK_CONTACTS),
        ("rebuild_working", OUTPUT_REBUILD_WORKING),
        ("existing_lake", OUTPUT_CONTACT_LAKE_ALL_CONTACTS),
        ("resolved_manual_review", OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS),
    ):
        rows = read_csv(path)
        if rows:
            sources.append((label, rows))

    merged: list[dict[str, str]] = []
    source_counts: dict[str, int] = {}
    for label, rows in sources:
        merged.extend(rows)
        source_counts[label] = len(rows)

    starting = len(merged)
    backup_contact_lake_before_write(label="pre_merge")

    tmp_path = OUTPUT_CONTACT_LAKE_ALL_CONTACTS.parent / "_merge_tmp_contacts.csv"
    from .csv_io import write_csv
    write_csv(tmp_path, merged, CONTACT_FIELDNAMES)

    dedupe_stats = dedupe_contact_lake(tmp_path, write_back=True)
    write_csv(OUTPUT_CONTACTS, read_csv(OUTPUT_CONTACT_LAKE_DEDUPED), CONTACT_FIELDNAMES)

    lines = [
        "# Contact Lake Merge Report (RC-7D)",
        "",
        f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}",
        "",
        "## Source inputs",
        "",
    ]
    for label, count in source_counts.items():
        lines.append(f"- **{label}**: {count} rows")
    lines.extend([
        "",
        "## Merge results",
        "",
        f"- Combined rows (pre-dedupe): **{starting}**",
        f"- Deduped rows: **{dedupe_stats['deduped']}**",
        f"- Duplicates removed: **{dedupe_stats['removed']}**",
        f"- Athlete-ready (quality audit): **{dedupe_stats['athlete_ready']}**",
        "",
        "## Deduplication policy",
        "",
        "- Distinct roles at the same organization are preserved.",
        "- Exact duplicate paths/emails are removed.",
        "",
        "## Output files",
        "",
        f"- `{OUTPUT_CONTACT_LAKE_ALL_CONTACTS.name}`",
        f"- `{OUTPUT_CONTACT_LAKE_DEDUPED.name}`",
        f"- `{OUTPUT_CONTACT_LAKE_DUPLICATES_REMOVED.name}`",
        "",
    ])
    OUTPUT_CONTACT_LAKE_MERGE_REPORT.write_text("\n".join(lines), encoding="utf-8")

    return {
        "starting": starting,
        "deduped": dedupe_stats["deduped"],
        "removed": dedupe_stats["removed"],
        "athlete_ready": dedupe_stats["athlete_ready"],
        "source_counts": source_counts,
        "merge_report": str(OUTPUT_CONTACT_LAKE_MERGE_REPORT),
    }
