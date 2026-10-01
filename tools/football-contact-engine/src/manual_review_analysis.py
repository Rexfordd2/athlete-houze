"""Analyze manual review targets and classify failure patterns."""

from __future__ import annotations

from collections import Counter
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from .config import (
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_LAKE_COVERAGE_REPORT,
    OUTPUT_DISCOVERY_RUN_LOG,
    OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS,
    OUTPUT_MANUAL_REVIEW_FAILURE_PATTERNS,
    OUTPUT_RUN_LOG,
    ensure_dirs,
)
from .csv_io import read_csv, write_csv

ANALYSIS_FIELDS = [
    "organization_id", "organization_name", "opportunity_level", "organization_type",
    "failure_type", "website_url", "football_url", "staff_url", "contact_url",
    "source_url", "has_existing_contact", "recommended_action", "notes",
]

FAILURE_TYPES = frozenset({
    "missing_website_url", "missing_football_url", "missing_contact_url",
    "missing_staff_url", "needs_search_enrichment", "JS required", "robots blocked",
    "404 / dead URL", "international language uncertainty", "high school page unclear",
    "youth/flag registration page only", "general_league_page_only",
    "no football-specific page found", "parser missed obvious contact page",
    "needs sitemap scan", "needs search query expansion", "source exists but not crawled",
    "already_resolved", "unknown",
})

LEAGUE_PAGE_PATTERNS = ("/teams", "/team/", "nfl.com/teams", "cfl.ca/teams", "theufl.com/teams", "goifl.com/teams")


def _is_league_page(url: str) -> bool:
    lower = url.lower()
    return any(p in lower for p in LEAGUE_PAGE_PATTERNS)


def classify_org_failure(org: dict[str, str], existing_contact_org_ids: set[str]) -> tuple[str, str, str]:
    """Return (failure_type, recommended_action, notes)."""
    org_id = org.get("organization_id", "")
    if org_id in existing_contact_org_ids:
        return "already_resolved", "skip", "Contact already in lake"

    website = org.get("website_url", "")
    football = org.get("football_url", "")
    staff = org.get("staff_url", "")
    contact = org.get("contact_url", "")
    source = org.get("source_url", "")
    level = org.get("opportunity_level", "")
    org_type = org.get("organization_type", "")
    country = org.get("country", "")

    if source and _is_league_page(source) and not website:
        return "general_league_page_only", "resolve_with_team_site", "Source URL is league directory page"

    if not website and not football and not staff:
        if source and not _is_league_page(source):
            return "missing_website_url", "search_enrichment", "Has source but no website_url"
        return "general_league_page_only", "search_enrichment", "No team-specific website"

    if website and not football and level.startswith("college"):
        return "missing_football_url", "common_path_discovery", "College site without football_url"

    if not staff and not contact:
        if org.get("tryout_url") or org.get("registration_url"):
            return "youth/flag registration page only", "crawl_registration_page", "Only registration/tryout URL"
        if level == "high_school":
            return "high school page unclear", "common_path_discovery", "HS org without staff/contact URL"
        return "missing_contact_url", "common_path_discovery", "No staff_url or contact_url"

    if not staff and contact:
        return "missing_staff_url", "crawl_contact_url", "Has contact_url but no staff_url"

    if country and country not in ("US", "CA", "") and level.startswith("international"):
        return "international language uncertainty", "search_enrichment", f"International org ({country})"

    if staff or football or contact:
        return "source exists but not crawled", "contact_resolution", "URLs exist but not yet crawled"

    if not football and website:
        return "no football-specific page found", "sitemap_scan", "Website without football path"

    return "needs_search_enrichment", "search_enrichment", "Default — try search + path discovery"


def analyze_manual_review_targets(
    manual_review_csv: Path,
    *,
    orgs_csv: Optional[Path] = None,
    contacts_csv: Optional[Path] = None,
) -> dict[str, int]:
    """Analyze manual review targets and write analysis outputs."""
    ensure_dirs()
    orgs_path = orgs_csv or OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS
    contacts_path = contacts_csv or OUTPUT_CONTACT_LAKE_ALL_CONTACTS

    manual_rows = read_csv(manual_review_csv)
    all_orgs = read_csv(orgs_path)
    all_contacts = read_csv(contacts_path)

    org_map = {r["organization_id"]: r for r in all_orgs if r.get("organization_id")}
    contact_org_ids = {r["organization_id"] for r in all_contacts if r.get("organization_id")}

    # Unique org IDs from manual review; fall back to orgs without contacts
    target_org_ids: set[str] = set()
    for row in manual_rows:
        oid = row.get("organization_id", "")
        if oid:
            target_org_ids.add(oid)
    if len(target_org_ids) < 10:
        for row in all_orgs:
            oid = row.get("organization_id", "")
            if oid and oid not in contact_org_ids:
                target_org_ids.add(oid)

    analysis_rows: list[dict[str, str]] = []
    failure_counts: Counter[str] = Counter()

    for org_id in sorted(target_org_ids):
        org = org_map.get(org_id, {})
        if not org:
            org = next((r for r in manual_rows if r.get("organization_id") == org_id), {})
        failure_type, action, notes = classify_org_failure(org, contact_org_ids)
        failure_counts[failure_type] += 1
        analysis_rows.append({
            "organization_id": org_id,
            "organization_name": org.get("organization_name", ""),
            "opportunity_level": org.get("opportunity_level", ""),
            "organization_type": org.get("organization_type", ""),
            "failure_type": failure_type,
            "website_url": org.get("website_url", ""),
            "football_url": org.get("football_url", ""),
            "staff_url": org.get("staff_url", ""),
            "contact_url": org.get("contact_url", ""),
            "source_url": org.get("source_url", ""),
            "has_existing_contact": "true" if org_id in contact_org_ids else "false",
            "recommended_action": action,
            "notes": notes,
        })

    write_csv(OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS, analysis_rows, ANALYSIS_FIELDS)
    _write_failure_patterns(failure_counts, len(target_org_ids), manual_review_csv)

    return {
        "targets": len(target_org_ids),
        "analysis_rows": len(analysis_rows),
        "failure_types": len(failure_counts),
    }


def _write_failure_patterns(counts: Counter[str], total: int, source_csv: Path) -> None:
    lines = [
        "# Manual Review Failure Patterns",
        "",
        f"Source: `{source_csv.name}`",
        f"Unique organizations analyzed: **{total}**",
        "",
        "## Failure type distribution",
        "",
        "| Failure type | Count | % |",
        "|---|---:|---:|",
    ]
    for failure_type, count in counts.most_common():
        pct = round(100 * count / total, 1) if total else 0
        lines.append(f"| {failure_type} | {count} | {pct}% |")

    lines.extend([
        "",
        "## Top recommended actions",
        "",
    ])
    action_map: Counter[str] = Counter()
    analysis = read_csv(OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS)
    for row in analysis:
        action_map[row.get("recommended_action", "")] += 1
    for action, count in action_map.most_common(10):
        lines.append(f"- **{action}**: {count}")

    lines.extend([
        "",
        "## Next steps",
        "",
        "1. Run `python run.py --resolve-manual-review` for automated resolution",
        "2. Orgs with `source exists but not crawled` — highest conversion potential",
        "3. Orgs with `general_league_page_only` — need team-site discovery",
        "4. Orgs with `robots blocked` — try alternate official URLs or manual seed",
        "",
    ])
    OUTPUT_MANUAL_REVIEW_FAILURE_PATTERNS.write_text("\n".join(lines), encoding="utf-8")
