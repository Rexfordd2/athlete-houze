"""RC-7D Part 1: Freeze current outputs before contact lake rebuild."""

from __future__ import annotations

import zipfile
from datetime import datetime, timezone
from pathlib import Path

from .config import (
    OUTPUT_BACKUPS_DIR,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_COUNTS_JSON,
    OUTPUT_COUNTS_MD,
    OUTPUT_DISCOVERY_RUN_LOG,
    OUTPUT_RC7D_STARTING_STATE,
    OUTPUT_SITEMAP_CONTACT_CANDIDATES,
    OUTPUT_SOURCE_REGISTRY_EXPANDED,
    OUTPUT_STARTER_PACK_CONTACTS,
    OUTPUT_STARTER_PACK_ORGANIZATIONS,
    OUTPUT_STARTER_PACK_OPPORTUNITIES,
    OUTPUTS_DIR,
    SOURCE_REGISTRY_PATH,
    ensure_dirs,
)
from .output_protection import count_csv_rows

FREEZE_FILES = (
    "sitemap_contact_candidates.csv",
    "discovery_run_log.csv",
    "source_registry_expanded.csv",
    "discovered_organizations.csv",
    "contact_lake_all_organizations.csv",
    "contact_lake_all_contacts.csv",
    "contact_lake_deduped.csv",
    "contact_lake_all_opportunities.csv",
    "starter_pack_contacts.csv",
    "starter_pack_organizations.csv",
    "starter_pack_opportunities.csv",
    "output_counts.md",
    "output_counts.json",
    "contact_lake_restore_audit.md",
    "resolved_manual_review_contacts.csv",
)

STARTER_PACK_THRESHOLD = 100


def _timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def _classify_file(name: str, rows: int) -> str:
    if name.startswith("starter_pack_") or (
        name == "contact_lake_all_contacts.csv" and rows <= STARTER_PACK_THRESHOLD
    ):
        return "starter-pack-sized"
    if name in ("sitemap_contact_candidates.csv", "discovery_run_log.csv", "source_registry_expanded.csv"):
        return "discovery-metadata"
    if name in ("contact_lake_all_contacts.csv", "contact_lake_deduped.csv"):
        return "contact-lake"
    return "other"


def freeze_rc7d_state() -> dict[str, str | int]:
    """Create timestamped backup zip and starting-state report."""
    ensure_dirs()
    OUTPUT_BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    ts = _timestamp()
    zip_path = OUTPUT_BACKUPS_DIR / f"rc7d_pre_rebuild_{ts}.zip"

    written = 0
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name in FREEZE_FILES:
            path = OUTPUTS_DIR / name
            if path.exists():
                zf.write(path, arcname=name)
                written += 1
        if SOURCE_REGISTRY_PATH.exists():
            zf.write(SOURCE_REGISTRY_PATH, arcname=f"data/{SOURCE_REGISTRY_PATH.name}")
            written += 1

    lake_rows = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    expanded_lake_present = lake_rows > STARTER_PACK_THRESHOLD

    file_inventory: list[tuple[str, int, str]] = []
    for name in FREEZE_FILES:
        path = OUTPUTS_DIR / name
        rows = count_csv_rows(path) if path.suffix == ".csv" else (1 if path.exists() else 0)
        if path.exists():
            file_inventory.append((name, rows, _classify_file(name, rows)))

    lines = [
        "# RC-7D Rebuild Starting State",
        "",
        f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}",
        "",
        "## Pre-rebuild backup",
        "",
        f"- Zip: `{zip_path.name}` ({written} files)",
        "",
        "## 514-contact lake status",
        "",
        f"- `contact_lake_all_contacts.csv` rows: **{lake_rows}**",
        f"- Expanded lake (514-row) present on disk: **{'no' if not expanded_lake_present else 'yes'}**",
        "",
        "> RC-7C audit confirmed the prior ~514-contact expanded lake is **not recoverable**",
        "> from local disk backups. Rebuild proceeds from discovery metadata only.",
        "",
        "## Output inventory",
        "",
        "| File | Rows | Classification |",
        "|------|-----:|----------------|",
    ]
    for name, rows, classification in sorted(file_inventory):
        lines.append(f"| `{name}` | {rows} | {classification} |")

    starter_files = [n for n, _, c in file_inventory if c == "starter-pack-sized"]
    discovery_files = [n for n, _, c in file_inventory if c == "discovery-metadata"]
    lines.extend([
        "",
        "## Starter-pack-sized files",
        "",
    ])
    lines.extend(f"- `{n}`" for n in starter_files or ["_none_"])
    lines.extend([
        "",
        "## Discovery metadata files",
        "",
    ])
    lines.extend(f"- `{n}`" for n in discovery_files or ["_none_"])
    lines.append("")

    OUTPUT_RC7D_STARTING_STATE.write_text("\n".join(lines), encoding="utf-8")

    return {
        "backup_zip": str(zip_path),
        "files_backed_up": written,
        "lake_rows": lake_rows,
        "expanded_lake_present": expanded_lake_present,
        "sitemap_rows": count_csv_rows(OUTPUT_SITEMAP_CONTACT_CANDIDATES),
        "discovery_log_rows": count_csv_rows(OUTPUT_DISCOVERY_RUN_LOG),
        "starting_state": str(OUTPUT_RC7D_STARTING_STATE),
    }
