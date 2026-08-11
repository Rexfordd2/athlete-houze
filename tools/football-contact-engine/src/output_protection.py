"""RC-7C/7D: Protect expanded Contact Lake outputs from accidental overwrite."""

from __future__ import annotations

import csv
import logging
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from .config import (
    OUTPUT_CONTACT_COVERAGE_DASHBOARD,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_COUNTS_JSON,
    OUTPUT_COUNTS_MD,
    OUTPUT_IMPORT_REPORT,
    OUTPUT_WEEKLY_PACKAGE_DIR,
    OUTPUTS_DIR,
    ensure_dirs,
)

log = logging.getLogger("football-contact-engine")

EXPANDED_LAKE_ROW_THRESHOLD = 100
BACKUPS_DIR = OUTPUTS_DIR / "backups"

PROTECTED_LAKE_FILES = (
    "contact_lake_all_contacts.csv",
    "contact_lake_deduped.csv",
    "contact_lake_all_organizations.csv",
    "contact_lake_all_opportunities.csv",
    "athlete_ready_verified_contacts.csv",
    "athlete_ready_best_contact_paths.csv",
    "google_sheets_verified_contacts.csv",
    "nil_roster_football_contacts.csv",
    "football_contacts.csv",
    "discovered_organizations.csv",
    "football_opportunities.csv",
)

BACKUP_CONTACT_LAKE_FILES = (
    "contact_lake_all_contacts.csv",
    "contact_lake_deduped.csv",
    "athlete_ready_verified_contacts.csv",
    "athlete_ready_best_contact_paths.csv",
    "google_sheets_verified_contacts.csv",
    "nil_roster_football_contacts.csv",
    "import_report.md",
    "contact_coverage_dashboard.md",
    "output_counts.md",
    "output_counts.json",
)


def count_csv_rows(path: Path) -> int:
    """Return data row count (excluding header). Missing file => 0."""
    if not path.exists():
        return 0
    try:
        with path.open(newline="", encoding="utf-8", errors="replace") as fh:
            return max(sum(1 for _ in csv.reader(fh)) - 1, 0)
    except OSError:
        return 0


def is_expanded_contact_lake(path: Path | None = None) -> bool:
    from .config import OUTPUT_CONTACT_LAKE_ALL_CONTACTS

    target = path or OUTPUT_CONTACT_LAKE_ALL_CONTACTS
    return count_csv_rows(target) > EXPANDED_LAKE_ROW_THRESHOLD


def _timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def backup_outputs_before_write(
    filenames: tuple[str, ...] = PROTECTED_LAKE_FILES,
    *,
    label: str = "pre_write",
) -> Path | None:
    """Create timestamped zip backup of listed output files before destructive writes."""
    ensure_dirs()
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    existing = [OUTPUTS_DIR / name for name in filenames if (OUTPUTS_DIR / name).exists()]
    if not existing:
        return None

    zip_path = BACKUPS_DIR / f"{label}_{_timestamp()}.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in existing:
            zf.write(path, arcname=path.name)
        if OUTPUT_IMPORT_REPORT.exists():
            zf.write(OUTPUT_IMPORT_REPORT, arcname=OUTPUT_IMPORT_REPORT.name)
    log.warning("Created backup before write: %s (%d files)", zip_path, len(existing))
    return zip_path


def create_rc7c_backup_snapshot() -> Path:
    """RC-7C restore snapshot of core contact lake exports."""
    ensure_dirs()
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    snapshot_names = (
        "contact_lake_all_contacts.csv",
        "contact_lake_deduped.csv",
        "athlete_ready_verified_contacts.csv",
        "athlete_ready_best_contact_paths.csv",
        "google_sheets_verified_contacts.csv",
        "nil_roster_football_contacts.csv",
        "import_report.md",
        "contact_coverage_dashboard.md",
    )
    zip_path = BACKUPS_DIR / f"rc7c_restored_contact_lake_{_timestamp()}.zip"
    written = 0
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name in snapshot_names:
            path = OUTPUTS_DIR / name
            if path.exists():
                zf.write(path, arcname=path.name)
                written += 1
    log.info("RC-7C backup snapshot: %s (%d files)", zip_path, written)
    return zip_path


def copy_file_if_exists(src: Path, dest: Path) -> bool:
    if not src.exists():
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
    return True


def backup_contact_lake_before_write(*, label: str = "pre_contact_lake_write") -> Path | None:
    """RC-7D: Timestamped backup before any contact_lake_all_contacts.csv write."""
    rows = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    if rows == 0:
        return None
    return backup_outputs_before_write(
        filenames=("contact_lake_all_contacts.csv", "contact_lake_deduped.csv"),
        label=label,
    )


def backup_contact_lake() -> Path:
    """RC-7D: Full contact lake backup zip for restore."""
    ensure_dirs()
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = BACKUPS_DIR / f"contact_lake_backup_{_timestamp()}.zip"
    written = 0
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name in BACKUP_CONTACT_LAKE_FILES:
            path = OUTPUTS_DIR / name
            if path.exists():
                zf.write(path, arcname=name)
                written += 1
        if OUTPUT_WEEKLY_PACKAGE_DIR.exists():
            for child in OUTPUT_WEEKLY_PACKAGE_DIR.iterdir():
                if child.is_file():
                    zf.write(child, arcname=f"current_athlete_weekly_package/{child.name}")
                    written += 1
    log.info("Contact lake backup: %s (%d files)", zip_path, written)
    return zip_path


def latest_backup_path() -> str:
    """Return path to most recent contact_lake_backup zip, or empty string."""
    if not BACKUPS_DIR.exists():
        return ""
    backups = sorted(
        BACKUPS_DIR.glob("contact_lake_backup_*.zip"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    if not backups:
        rc7d = sorted(BACKUPS_DIR.glob("rc7d_pre_rebuild_*.zip"), key=lambda p: p.stat().st_mtime, reverse=True)
        if rc7d:
            return str(rc7d[0])
        return ""
    return str(backups[0])


def restore_contact_lake_from_backup(
    backup_path: Path,
    *,
    confirm_restore: bool = False,
) -> dict[str, str | int | bool]:
    """RC-7D: Restore contact lake from explicit backup zip (requires --confirm-restore)."""
    if not confirm_restore:
        return {
            "restored": False,
            "reason": "confirmation_required",
            "message": "Pass --confirm-restore to overwrite current contact lake outputs.",
            "backup": str(backup_path),
        }
    if not backup_path.exists():
        return {"restored": False, "reason": "backup_not_found", "backup": str(backup_path)}

    backup_contact_lake_before_write(label="pre_restore_overwrite")
    restored = 0
    with zipfile.ZipFile(backup_path) as zf:
        for member in zf.namelist():
            if member.endswith(".csv") and Path(member).name in BACKUP_CONTACT_LAKE_FILES:
                dest = OUTPUTS_DIR / Path(member).name
                dest.write_bytes(zf.read(member))
                restored += 1
            elif member.startswith("current_athlete_weekly_package/"):
                dest = OUTPUTS_DIR / member
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(zf.read(member))
                restored += 1

    from .contact_lake import rank_contact_lake, sync_lake_from_engine
    from .exports.google_sheets import export_google_sheets
    from .exports.nil_roster import export_nil_roster

    sync_lake_from_engine()
    rank_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    export_google_sheets()
    export_nil_roster()

    rows = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    return {
        "restored": True,
        "backup": str(backup_path),
        "files_restored": restored,
        "rows": rows,
    }
