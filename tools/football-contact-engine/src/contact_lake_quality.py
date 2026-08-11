"""RC-7B: Deduplicate and quality-check Complete Contact Lake rows."""

from __future__ import annotations

import re
from collections import Counter
from pathlib import Path
from typing import Optional

from .config import (
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_CONTACT_LAKE_DUPLICATES_REMOVED,
    OUTPUT_CONTACT_LAKE_QUALITY_AUDIT,
    OUTPUT_CONTACT_LAKE_QUALITY_REPORT,
    OUTPUT_CONTACTS,
    ensure_dirs,
)
from .csv_io import CONTACT_FIELDNAMES, read_csv, write_csv
from .verification import get_athlete_use_status

PRIVATE_FIELD_PATTERNS = re.compile(
    r"parent_|minor_|guardian_|student_dob|student_email",
    re.IGNORECASE,
)
FICTIONAL_MARKERS = ("fictional", "sample@", "example@", "demo@", "placeholder", "test@example")


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _normalize_url(url: str) -> str:
    return url.strip().rstrip("/").lower()


def _dedupe_keys(row: dict[str, str]) -> list[str]:
    org = row.get("organization_name", "").strip().lower()
    org_id = row.get("organization_id", "").strip().lower()
    name = row.get("contact_name", "").strip().lower()
    title = row.get("title", "").strip().lower()
    email = _normalize_email(row.get("email", ""))
    source = _normalize_url(row.get("source_url", ""))
    path_type = row.get("contact_path_type", "").strip().lower()
    form = _normalize_url(row.get("contact_form_url", ""))
    profile = _normalize_url(row.get("staff_profile_url", ""))

    keys: list[str] = []
    if org and name and title and email:
        keys.append(f"name|{org}|{name}|{title}|{email}")
    if org and source and path_type and name and title:
        keys.append(f"path|{org}|{source}|{path_type}|{name}|{title}")
    elif org and source and path_type and not name and not title:
        keys.append(f"path_generic|{org}|{source}|{path_type}")
    if org_id and form:
        keys.append(f"form|{org_id}|{form}")
    if email and org_id:
        keys.append(f"email|{org_id}|{email}")
    if profile and org_id and name:
        keys.append(f"profile|{org_id}|{profile}|{name}|{title}")
    # Exact path duplicate (generic staff directory rows)
    if org_id and source and path_type:
        keys.append(
            f"fingerprint|{org_id}|{source}|{path_type}|{name}|{title}|{email}|{form}|{profile}"
        )
    if not keys:
        keys.append(f"contact_id|{row.get('contact_id', '')}")
    return keys


def _quality_issues(row: dict[str, str]) -> list[str]:
    issues: list[str] = []
    for field in ("source_url", "source_domain", "verification_status", "contact_path_type"):
        if not row.get(field, "").strip():
            issues.append(f"missing_{field}")

    if row.get("athlete_use_allowed", "") == "":
        issues.append("missing_athlete_use_allowed")
    if row.get("contact_priority", "") == "":
        issues.append("missing_contact_priority")

    for key in row:
        if PRIVATE_FIELD_PATTERNS.search(key):
            issues.append(f"private_field:{key}")

    email = row.get("email", "").lower()
    notes = (row.get("notes", "") + row.get("organization_name", "")).lower()
    if any(m in email or m in notes for m in FICTIONAL_MARKERS):
        issues.append("fictional_or_sample_row")

    status = row.get("verification_status", "")
    if status in ("stale", "do_not_use"):
        issues.append("excluded_from_athlete_ready")
    if status == "fallback_only" and "fallback" not in row.get("verification_notes", "").lower():
        issues.append("fallback_label_check")

    if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        issues.append("invalid_email_format")

    return issues


def dedupe_contact_lake(
    input_csv: Optional[Path] = None,
    *,
    write_back: bool = True,
) -> dict[str, int]:
    """Deduplicate contact lake and write quality audit outputs."""
    ensure_dirs()
    lake_path = input_csv or OUTPUT_CONTACT_LAKE_ALL_CONTACTS
    rows = read_csv(lake_path)
    starting_count = len(rows)

    seen_keys: set[str] = set()
    deduped: list[dict[str, str]] = []
    removed: list[dict[str, str]] = []
    audit_rows: list[dict[str, str]] = []

    for row in rows:
        keys = _dedupe_keys(row)
        is_dup = any(k in seen_keys for k in keys)
        issues = _quality_issues(row)
        athlete_ready = (
            get_athlete_use_status_from_row(row)
            and "excluded_from_athlete_ready" not in issues
            and "fictional_or_sample_row" not in issues
        )

        audit_rows.append({
            "contact_id": row.get("contact_id", ""),
            "organization_id": row.get("organization_id", ""),
            "organization_name": row.get("organization_name", ""),
            "verification_status": row.get("verification_status", ""),
            "contact_path_type": row.get("contact_path_type", ""),
            "quality_issues": "; ".join(issues) if issues else "",
            "is_duplicate": "true" if is_dup else "false",
            "athlete_ready": "true" if athlete_ready else "false",
        })

        if is_dup:
            removed.append({**row, "duplicate_reason": keys[0]})
            continue
        for k in keys:
            seen_keys.add(k)
        deduped.append(row)

    write_csv(OUTPUT_CONTACT_LAKE_QUALITY_AUDIT, audit_rows, [
        "contact_id", "organization_id", "organization_name",
        "verification_status", "contact_path_type", "quality_issues",
        "is_duplicate", "athlete_ready",
    ])
    write_csv(OUTPUT_CONTACT_LAKE_DEDUPED, deduped, CONTACT_FIELDNAMES)
    write_csv(OUTPUT_CONTACT_LAKE_DUPLICATES_REMOVED, removed, CONTACT_FIELDNAMES + ["duplicate_reason"])
    _write_quality_report(starting_count, len(deduped), len(removed), audit_rows)

    if write_back:
        from .output_protection import backup_contact_lake_before_write
        backup_contact_lake_before_write(label="pre_dedupe_writeback")
        write_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS, deduped, CONTACT_FIELDNAMES)
        write_csv(OUTPUT_CONTACTS, deduped, CONTACT_FIELDNAMES)

    return {
        "starting": starting_count,
        "deduped": len(deduped),
        "removed": len(removed),
        "athlete_ready": sum(1 for a in audit_rows if a["athlete_ready"] == "true"),
        "stale": sum(1 for r in deduped if r.get("verification_status") == "stale"),
        "fallback": sum(1 for r in deduped if r.get("verification_status") == "fallback_only"),
    }


def get_athlete_use_status_from_row(row: dict[str, str]) -> bool:
    from .types import row_to_contact
    try:
        return get_athlete_use_status(row_to_contact(row))
    except Exception:
        return row.get("athlete_use_allowed", "").lower() == "true"


def _write_quality_report(
    starting: int,
    deduped: int,
    removed: int,
    audit_rows: list[dict[str, str]],
) -> None:
    issue_counts = Counter()
    for a in audit_rows:
        for issue in a.get("quality_issues", "").split("; "):
            if issue:
                issue_counts[issue] += 1

    lines = [
        "# Contact Lake Quality Report (RC-7B)",
        "",
        "## Deduplication",
        "",
        f"- Starting rows: **{starting}**",
        f"- Deduped rows: **{deduped}**",
        f"- Duplicates removed: **{removed}**",
        "",
        "## Quality summary",
        "",
        f"- Athlete-ready rows: **{sum(1 for a in audit_rows if a['athlete_ready'] == 'true')}**",
        f"- Rows with quality issues: **{sum(1 for a in audit_rows if a.get('quality_issues'))}**",
        "",
        "## Top quality issues",
        "",
    ]
    for issue, count in issue_counts.most_common(15):
        lines.append(f"- {issue}: **{count}**")

    lines.extend([
        "",
        "## Deduplication keys used",
        "",
        "- organization_name + contact_name + title + email",
        "- organization_name + source_url + contact_path_type + contact_name + title",
        "- organization_id + contact_form_url",
        "- normalized email",
        "- normalized staff_profile_url",
        "",
        "Distinct contacts with same school but different roles are preserved.",
        "",
    ])
    OUTPUT_CONTACT_LAKE_QUALITY_REPORT.write_text("\n".join(lines), encoding="utf-8")
