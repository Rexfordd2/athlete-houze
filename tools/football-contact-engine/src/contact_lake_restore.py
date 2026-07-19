"""RC-7C: Audit, restore, and document Contact Lake backup candidates."""

from __future__ import annotations

import csv
import io
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from .config import (
    OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_CONTACT_RESOLUTION_LOG,
    OUTPUT_GOOGLE_VERIFIED_CONTACTS,
    OUTPUT_NIL_CONTACTS,
    OUTPUT_UNRESOLVED_ORGANIZATIONS,
    OUTPUTS_DIR,
    TOOL_ROOT,
    ensure_dirs,
)
from .output_protection import (
    copy_file_if_exists,
    count_csv_rows,
    create_rc7c_backup_snapshot,
    is_expanded_contact_lake,
)
from .csv_io import read_csv

RESTORE_AUDIT_PATH = OUTPUTS_DIR / "contact_lake_restore_audit.md"
MANUAL_REVIEW_BLOCKERS_PATH = OUTPUTS_DIR / "manual_review_blockers.md"

CANDIDATE_GLOBS = (
    "contact_lake_all_contacts.csv",
    "contact_lake_deduped.csv",
    "google_sheets_verified_contacts.csv",
    "nil_roster_football_contacts.csv",
    "football_contacts.csv",
    "verified_contacts.csv",
    "football_opportunity_graph_workbook.xlsx",
    "football_opportunity_engine.zip",
)

SEARCH_DIRS = (
    OUTPUTS_DIR,
    TOOL_ROOT / "backups",
    TOOL_ROOT / "output_backups",
    TOOL_ROOT / "archives",
    TOOL_ROOT,
)


def _file_mtime_iso(path: Path) -> str:
    return datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _rows_in_zip(zip_path: Path, member: str) -> int:
    with zipfile.ZipFile(zip_path) as zf:
        data = zf.read(member)
    return max(sum(1 for _ in csv.reader(io.StringIO(data.decode("utf-8", errors="replace")))) - 1, 0)


def scan_restore_candidates() -> list[dict[str, str | int]]:
    """Find candidate files that may contain an expanded contact lake."""
    candidates: list[dict[str, str | int]] = []
    seen: set[str] = set()

    for base in SEARCH_DIRS:
        if not base.exists():
            continue
        for pattern in ("*.csv", "*.zip", "*.xlsx"):
            for path in base.rglob(pattern):
                key = str(path.resolve())
                if key in seen:
                    continue
                name_lower = path.name.lower()
                if not any(token in name_lower for token in (
                    "contact_lake", "verified_contacts", "football_contacts",
                    "nil_roster_football", "opportunity_engine", "opportunity_graph",
                )):
                    continue
                seen.add(key)
                entry: dict[str, str | int] = {
                    "path": str(path.relative_to(TOOL_ROOT)) if path.is_relative_to(TOOL_ROOT) else str(path),
                    "modified": _file_mtime_iso(path),
                    "rows": "",
                    "notes": "",
                }
                if path.suffix == ".csv":
                    entry["rows"] = count_csv_rows(path)
                elif path.suffix == ".zip":
                    try:
                        with zipfile.ZipFile(path) as zf:
                            for member in zf.namelist():
                                if member.endswith(".csv") and "contact" in member.lower():
                                    rows = _rows_in_zip(path, member)
                                    candidates.append({
                                        "path": f"{entry['path']}::{member}",
                                        "modified": entry["modified"],
                                        "rows": rows,
                                        "notes": "zip member",
                                    })
                    except (zipfile.BadZipFile, OSError) as exc:
                        entry["notes"] = f"zip error: {exc}"
                        entry["rows"] = 0
                    continue
                elif path.suffix == ".xlsx":
                    try:
                        from openpyxl import load_workbook

                        wb = load_workbook(path, read_only=True)
                        for sheet in ("Complete Contact Lake", "Athlete Ready Contacts"):
                            if sheet in wb.sheetnames:
                                ws = wb[sheet]
                                rows = max((ws.max_row or 1) - 1, 0)
                                candidates.append({
                                    "path": f"{entry['path']}::{sheet}",
                                    "modified": entry["modified"],
                                    "rows": rows,
                                    "notes": "xlsx sheet",
                                })
                        wb.close()
                    except Exception as exc:
                        entry["notes"] = f"xlsx error: {exc}"
                        entry["rows"] = 0
                    continue
                candidates.append(entry)

    candidates.sort(key=lambda c: (int(c.get("rows") or 0), c.get("modified", "")), reverse=True)
    return candidates


def choose_restore_source(candidates: list[dict[str, str | int]]) -> Optional[dict[str, str | int]]:
    """Pick the best restore candidate (prefer >=400 contact rows)."""
    csv_candidates = [c for c in candidates if isinstance(c.get("rows"), int) and int(c["rows"]) >= 400]
    if not csv_candidates:
        return None
    return csv_candidates[0]


def _resolve_candidate_path(entry: dict[str, str | int]) -> tuple[Path, Optional[str]]:
    raw = str(entry["path"])
    if "::" in raw:
        zip_rel, member = raw.split("::", 1)
        return TOOL_ROOT / zip_rel, member
    return TOOL_ROOT / raw, None


def restore_from_candidate(entry: dict[str, str | int]) -> dict[str, int | str | bool]:
    """Copy chosen candidate into canonical contact lake outputs."""
    ensure_dirs()
    path, zip_member = _resolve_candidate_path(entry)
    if zip_member:
        with zipfile.ZipFile(path) as zf:
            data = zf.read(zip_member)
        tmp = OUTPUTS_DIR / "_restore_tmp_contacts.csv"
        tmp.write_bytes(data)
        source = tmp
    else:
        source = path

    restored_rows = count_csv_rows(source)
    copy_file_if_exists(source, OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    copy_file_if_exists(source, OUTPUT_CONTACT_LAKE_DEDUPED)

    from .contact_lake import rank_contact_lake, sync_lake_from_engine

    sync_lake_from_engine()
    rank_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)

    from .exports.google_sheets import export_google_sheets
    from .exports.nil_roster import export_nil_roster

    export_google_sheets()
    export_nil_roster()

    if zip_member and (OUTPUTS_DIR / "_restore_tmp_contacts.csv").exists():
        (OUTPUTS_DIR / "_restore_tmp_contacts.csv").unlink(missing_ok=True)

    return {
        "restored": True,
        "source": str(entry["path"]),
        "rows": restored_rows,
    }


def generate_restore_audit() -> dict[str, str | int | bool]:
    ensure_dirs()
    candidates = scan_restore_candidates()
    current_rows = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    starter_sized = current_rows <= 100
    chosen = choose_restore_source(candidates)

    lines = [
        "# Contact Lake Restore Audit (RC-7C)",
        "",
        f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}",
        "",
        "## Current outputs",
        "",
        f"- `contact_lake_all_contacts.csv`: **{current_rows}** rows",
        f"- Starter-pack sized only (<=100 rows): **{'yes' if starter_sized else 'no'}**",
        "",
        "## Candidate files scanned",
        "",
        "| Path | Rows | Modified (UTC) | Notes |",
        "|------|-----:|----------------|-------|",
    ]
    for c in candidates:
        lines.append(
            f"| `{c['path']}` | {c.get('rows', '')} | {c.get('modified', '')} | {c.get('notes', '')} |"
        )

    lines.extend(["", "## Chosen source of truth", ""])
    if chosen:
        lines.extend([
            f"- **Selected:** `{chosen['path']}`",
            f"- **Rows:** {chosen['rows']}",
            f"- **Why:** Highest row count >= 400 among candidates (expanded lake target ~514).",
        ])
    else:
        lines.extend([
            "- **None found** with >= 400 contact rows.",
            "- Engine log confirms a 514-row deduped lake existed at 2026-07-08 13:21 UTC,",
            "  but `write-verified-starter-pack` at 13:23 UTC overwrote outputs with 55 starter rows.",
            "- No timestamped backup zip or archive containing the expanded lake was found on disk.",
        ])

    RESTORE_AUDIT_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {
        "candidates": len(candidates),
        "current_rows": current_rows,
        "starter_sized": starter_sized,
        "chosen": bool(chosen),
        "audit_path": str(RESTORE_AUDIT_PATH.relative_to(TOOL_ROOT)),
    }


def restore_contact_lake() -> dict[str, int | str | bool]:
    """Audit candidates and restore expanded lake when a valid backup exists."""
    audit = generate_restore_audit()
    candidates = scan_restore_candidates()
    chosen = choose_restore_source(candidates)
    if not chosen:
        return {
            **audit,
            "restored": False,
            "reason": "no_valid_backup_found",
        }

    result = restore_from_candidate(chosen)
    snapshot = create_rc7c_backup_snapshot()
    return {
        **audit,
        **result,
        "snapshot": str(snapshot.relative_to(TOOL_ROOT)),
    }


def _classify_blocker(failure_reason: str, resolution_rows: list[dict[str, str]]) -> str:
    reason = failure_reason.lower()
    log_text = " ".join(
        f"{r.get('status', '')} {r.get('failure_reason', '')}" for r in resolution_rows
    ).lower()

    if "robots" in reason or ("blocked" in log_text and "timeout" not in reason):
        return "robots blocked"
    if "timeout" in reason:
        return "timeout"
    if "404" in reason or "dead" in reason:
        return "dead URL"
    if "redirect" in reason:
        return "redirect loop"
    if "js" in reason or "js" in log_text:
        return "JS-only"
    if "missing_website" in reason or "no official" in reason:
        return "missing official site"
    if "missing_football" in reason or "football-specific" in reason:
        return "no football-specific page"
    return "requires human verification"


def write_manual_review_blockers() -> dict[str, int]:
    ensure_dirs()
    unresolved = read_csv(OUTPUT_UNRESOLVED_ORGANIZATIONS)
    resolution_log = read_csv(OUTPUT_CONTACT_RESOLUTION_LOG)
    log_by_org: dict[str, list[dict[str, str]]] = {}
    for row in resolution_log:
        log_by_org.setdefault(row.get("organization_id", ""), []).append(row)

    groups: dict[str, list[dict[str, str]]] = {}
    for org in unresolved:
        org_id = org.get("organization_id", "")
        bucket = _classify_blocker(org.get("failure_reason", ""), log_by_org.get(org_id, []))
        groups.setdefault(bucket, []).append(org)

    order = (
        "robots blocked",
        "timeout",
        "dead URL",
        "redirect loop",
        "JS-only",
        "missing official site",
        "no football-specific page",
        "requires human verification",
    )

    lines = [
        "# Manual Review Blockers (RC-7C)",
        "",
        f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}",
        "",
        "> Unresolved organizations remain for **founder/operator review only**.",
        "> Do not re-crawl robots-blocked, dead, timeout, or JS-blocked pages automatically.",
        "> These rows are **not** athlete-ready recommendations.",
        "",
        f"Total unresolved organizations: **{len(unresolved)}**",
        "",
    ]
    for bucket in order:
        rows = groups.get(bucket, [])
        lines.extend([f"## {bucket} ({len(rows)})", ""])
        if not rows:
            lines.append("_None._")
        else:
            for org in rows[:50]:
                lines.append(
                    f"- **{org.get('organization_name', '')}** "
                    f"(`{org.get('organization_id', '')}`) — {org.get('failure_reason', '')}"
                )
            if len(rows) > 50:
                lines.append(f"- _…and {len(rows) - 50} more_")
        lines.append("")

    MANUAL_REVIEW_BLOCKERS_PATH.write_text("\n".join(lines), encoding="utf-8")
    return {"unresolved": len(unresolved), "groups": len(groups)}
