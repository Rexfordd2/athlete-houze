"""RC-7B: Analyze remaining manual review targets by failure reason."""

from __future__ import annotations

from collections import Counter
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from .config import (
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_RESOLUTION_LOG,
    OUTPUT_FINAL_MANUAL_REVIEW_ANALYSIS,
    OUTPUT_FINAL_MANUAL_REVIEW_SUMMARY,
    OUTPUT_UNRESOLVED_ORGANIZATIONS,
    ensure_dirs,
)
from .csv_io import read_csv, write_csv

ANALYSIS_FIELDS = [
    "organization_id", "organization_name", "opportunity_level", "organization_type",
    "review_reason", "failure_type", "website_url", "football_url", "staff_url",
    "contact_url", "source_url", "has_existing_contact", "resolution_failure",
    "recommended_action", "notes",
]

REVIEW_REASONS = frozenset({
    "no official site found",
    "no contact page found",
    "no football-specific page found",
    "JS blocked",
    "robots blocked",
    "404/dead URL",
    "redirect loop",
    "international language uncertainty",
    "high school page unclear",
    "youth/flag registration only",
    "social-only source",
    "source exists but parser failed",
    "requires manual human verification",
    "already_resolved",
})

SOCIAL_DOMAINS = frozenset({
    "facebook.com", "instagram.com", "twitter.com", "x.com", "tiktok.com",
    "linkedin.com", "youtube.com",
})


def _is_social_url(url: str) -> bool:
    host = urlparse(url).netloc.lower().removeprefix("www.")
    return any(host == d or host.endswith("." + d) for d in SOCIAL_DOMAINS)


def _log_signals(org_id: str, resolution_log: list[dict[str, str]]) -> dict[str, bool]:
    entries = [e for e in resolution_log if e.get("organization_id") == org_id]
    statuses = {e.get("status", "") for e in entries}
    http_codes = {e.get("http_status", "") for e in entries}
    return {
        "js_blocked": any("js" in (e.get("failure_reason", "") + e.get("status", "")).lower() for e in entries),
        "robots_blocked": "blocked" in statuses and not any(e.get("http_status") == "200" for e in entries),
        "dead_404": "404" in " ".join(http_codes) or any("404" in e.get("failure_reason", "") for e in entries),
        "redirect_loop": any("redirect" in e.get("failure_reason", "").lower() for e in entries),
        "parser_failed": any(e.get("status") == "ok" and e.get("contacts_found", "0") == "0" for e in entries),
    }


def classify_review_reason(
    org: dict[str, str],
    *,
    has_contact: bool,
    resolution_failure: str = "",
    log_signals: Optional[dict[str, bool]] = None,
) -> tuple[str, str, str]:
    """Return (review_reason, recommended_action, notes)."""
    if has_contact:
        return "already_resolved", "skip", "Contact path exists in lake"

    signals = log_signals or {}
    website = org.get("website_url", "")
    football = org.get("football_url", "")
    staff = org.get("staff_url", "")
    contact = org.get("contact_url", "")
    source = org.get("source_url", "")
    level = org.get("opportunity_level", "")
    org_type = org.get("organization_type", "")
    country = org.get("country", "")

    if signals.get("js_blocked"):
        return "JS blocked", "manual_verification", "Site requires JavaScript rendering"
    if signals.get("robots_blocked"):
        return "robots blocked", "alternate_official_url", "Robots.txt blocked automated fetch"
    if signals.get("dead_404"):
        return "404/dead URL", "search_enrichment", "Attempted URLs returned 404"
    if signals.get("redirect_loop"):
        return "redirect loop", "manual_verification", "Redirect loop detected"
    if signals.get("parser_failed"):
        return "source exists but parser failed", "manual_crawl", "Page fetched but no contacts parsed"

    if source and _is_social_url(source) and not website:
        return "social-only source", "find_official_site", "Only social profile URL available"

    if org.get("tryout_url") or org.get("registration_url"):
        if level in ("flag_youth", "flag_adult", "youth", "flag_elite") or "flag" in org_type:
            return "youth/flag registration only", "crawl_registration_page", "Only registration/tryout URL"

    if country and country not in ("US", "CA", "") and level.startswith("international"):
        return "international language uncertainty", "manual_verification", f"International org ({country})"

    if level == "high_school" and website and not staff and not contact:
        return "high school page unclear", "common_path_discovery", "HS site without clear staff/contact path"

    if resolution_failure == "missing_football_url" or (website and not football):
        return "no football-specific page found", "sitemap_scan", "Website without football path"

    if resolution_failure in ("missing_contact_url", "missing_staff_url", "fetch timeout"):
        if website or football:
            return "no contact page found", "common_path_discovery", resolution_failure or "No staff/contact URL"
        return "no official site found", "search_enrichment", resolution_failure or "No website URL"

    if not website and not football and not staff:
        return "no official site found", "search_enrichment", "No team-specific website"

    if staff or football or contact:
        return "source exists but parser failed", "contact_resolution", "URLs exist but crawl incomplete"

    return "requires manual human verification", "manual_verification", "Unable to auto-classify — human review"


def analyze_final_manual_review(
    manual_review_csv: Path,
    *,
    orgs_csv: Optional[Path] = None,
    contacts_csv: Optional[Path] = None,
    resolution_log_csv: Optional[Path] = None,
    unresolved_csv: Optional[Path] = None,
) -> dict[str, int]:
    """Analyze remaining manual review targets and write RC-7B outputs."""
    ensure_dirs()
    orgs_path = orgs_csv or OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS
    contacts_path = contacts_csv or OUTPUT_CONTACT_LAKE_ALL_CONTACTS
    log_path = resolution_log_csv or OUTPUT_CONTACT_RESOLUTION_LOG
    unresolved_path = unresolved_csv or OUTPUT_UNRESOLVED_ORGANIZATIONS

    manual_rows = read_csv(manual_review_csv)
    all_orgs = read_csv(orgs_path)
    all_contacts = read_csv(contacts_path)
    resolution_log = read_csv(log_path) if log_path.exists() else []
    unresolved = read_csv(unresolved_path) if unresolved_path.exists() else []

    org_map = {r["organization_id"]: r for r in all_orgs if r.get("organization_id")}
    contact_org_ids = {r["organization_id"] for r in all_contacts if r.get("organization_id")}
    unresolved_map = {r["organization_id"]: r.get("failure_reason", "") for r in unresolved}

    target_org_ids: list[str] = []
    seen: set[str] = set()
    for row in manual_rows:
        oid = row.get("organization_id", "")
        if oid and oid not in seen:
            seen.add(oid)
            target_org_ids.append(oid)

    analysis_rows: list[dict[str, str]] = []
    reason_counts: Counter[str] = Counter()

    for org_id in sorted(target_org_ids):
        org = org_map.get(org_id, {})
        if not org:
            org = next((r for r in manual_rows if r.get("organization_id") == org_id), {})
        has_contact = org_id in contact_org_ids
        log_sig = _log_signals(org_id, resolution_log)
        resolution_failure = unresolved_map.get(org_id, "")
        reason, action, notes = classify_review_reason(
            org,
            has_contact=has_contact,
            resolution_failure=resolution_failure,
            log_signals=log_sig,
        )
        reason_counts[reason] += 1
        analysis_rows.append({
            "organization_id": org_id,
            "organization_name": org.get("organization_name", ""),
            "opportunity_level": org.get("opportunity_level", ""),
            "organization_type": org.get("organization_type", ""),
            "review_reason": reason,
            "failure_type": resolution_failure or reason,
            "website_url": org.get("website_url", ""),
            "football_url": org.get("football_url", ""),
            "staff_url": org.get("staff_url", ""),
            "contact_url": org.get("contact_url", ""),
            "source_url": org.get("source_url", ""),
            "has_existing_contact": "true" if has_contact else "false",
            "resolution_failure": resolution_failure,
            "recommended_action": action,
            "notes": notes,
        })

    write_csv(OUTPUT_FINAL_MANUAL_REVIEW_ANALYSIS, analysis_rows, ANALYSIS_FIELDS)
    _write_summary(reason_counts, len(target_org_ids), manual_review_csv)
    return {
        "targets": len(target_org_ids),
        "reason_types": len(reason_counts),
        "analysis_rows": len(analysis_rows),
    }


def _write_summary(counts: Counter[str], total: int, source_csv: Path) -> None:
    lines = [
        "# Final Manual Review Analysis (RC-7B)",
        "",
        f"Source: `{source_csv.name}`",
        f"Unique organizations analyzed: **{total}**",
        "",
        "## Counts by review reason",
        "",
        "| Review reason | Count | % |",
        "|---|---:|---:|",
    ]
    for reason, count in counts.most_common():
        pct = round(100 * count / total, 1) if total else 0
        lines.append(f"| {reason} | {count} | {pct}% |")

    lines.extend([
        "",
        "## Recommended actions",
        "",
        "1. Orgs with `source exists but parser failed` — highest conversion potential",
        "2. Orgs with `no contact page found` — try common path + sitemap discovery",
        "3. Orgs with `robots blocked` or `JS blocked` — manual verification only",
        "4. Orgs with `no official site found` — search enrichment with official-domain patterns",
        "",
        "## Next command",
        "",
        "```bash",
        "python run.py --resolve-manual-review --input-csv outputs/athlete_manual_review_targets.csv --max-orgs 46 --provider auto --delay 2",
        "```",
        "",
    ])
    OUTPUT_FINAL_MANUAL_REVIEW_SUMMARY.write_text("\n".join(lines), encoding="utf-8")
