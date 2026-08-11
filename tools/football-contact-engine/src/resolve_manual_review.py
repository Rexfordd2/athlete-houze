"""Orchestrate manual review conversion and merge resolved contacts into Contact Lake."""

from __future__ import annotations

import logging
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from pathlib import Path
from typing import Optional

from .config import (
    OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_RESOLUTION_LOG,
    OUTPUT_CONTACTS,
    OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS,
    OUTPUT_ORGS,
    OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS,
    OUTPUT_RESOLVED_MANUAL_REVIEW_ORGANIZATIONS,
    OUTPUT_SITEMAP_CONTACT_CANDIDATES,
    OUTPUT_UNRESOLVED_FAILURE_REPORT,
    OUTPUT_UNRESOLVED_ORGANIZATIONS,
    ensure_dirs,
)
from .contact_lake import rank_contact_lake, sync_lake_from_engine, write_contact_lake
from .contact_resolution import (
    CONTACT_RESOLUTION_LOG_FIELDS,
    ResolutionResult,
    resolve_contact_paths_for_organization,
    write_contact_resolution_log,
)
from .coverage_dashboard import write_contact_coverage_dashboard
from .csv_io import CONTACT_FIELDNAMES, ORG_FIELDNAMES, read_csv, write_csv
from .contact_lake_quality import dedupe_contact_lake
from .final_manual_review_analysis import analyze_final_manual_review
from .manual_review_analysis import analyze_manual_review_targets
from .pipeline import append_logs, dedupe_contacts
from .search_enrichment import enrich_organization_from_search, pick_search_provider
from .sitemap_discovery import discover_sitemap_candidates
from .types import FootballContact, FootballOrganization, row_to_contact, row_to_org, utc_now_iso
from .verification import verify_contact_row


RESOLVED_ORG_FIELDS = [
    "organization_id", "organization_name", "opportunity_level",
    "contacts_resolved", "best_source_url", "resolution_method", "resolved_at",
]

UNRESOLVED_ORG_FIELDS = [
    "organization_id", "organization_name", "opportunity_level",
    "failure_reason", "website_url", "source_url", "attempted_url_count", "notes",
]


def resolve_manual_review(
    input_csv: Path,
    *,
    max_orgs: int = 500,
    provider: str = "auto",
    delay: float = 2,
    render_js: bool = False,
    use_search: bool = False,
    use_sitemap: bool = False,
    org_timeout_sec: int = 25,
) -> dict[str, int]:
    """Convert manual review targets into resolved contact paths."""
    ensure_dirs()

    # Part 1: Analyze
    analysis_stats = analyze_manual_review_targets(input_csv)
    final_analysis_stats = analyze_final_manual_review(input_csv)

    manual_rows = read_csv(input_csv)
    all_orgs = read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS) or read_csv(OUTPUT_ORGS)
    existing_contacts = [row_to_contact(r) for r in read_csv(OUTPUT_CONTACTS)]
    existing_org_ids_with_contacts = {c.organization_id for c in existing_contacts}

    org_map = {r["organization_id"]: r for r in all_orgs if r.get("organization_id")}

    # Unique unresolved org IDs from manual review, then fall back to orgs without contacts
    target_ids: list[str] = []
    seen: set[str] = set()
    for row in manual_rows:
        oid = row.get("organization_id", "")
        if oid and oid not in seen and oid not in existing_org_ids_with_contacts:
            seen.add(oid)
            target_ids.append(oid)

    # Fall back: organizations in lake/discovered set that have no contacts yet
    if len(target_ids) < max_orgs:
        for row in all_orgs:
            oid = row.get("organization_id", "")
            if oid and oid not in seen and oid not in existing_org_ids_with_contacts:
                seen.add(oid)
                target_ids.append(oid)
                if len(target_ids) >= max_orgs:
                    break

    analysis = read_csv(OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS)
    analysis_map = {r["organization_id"]: r for r in analysis}

    # Prioritize: source exists but not crawled > missing_contact > general_league
    priority_order = {
        "source exists but not crawled": 0,
        "missing_contact_url": 1,
        "missing_staff_url": 2,
        "missing_football_url": 3,
        "general_league_page_only": 4,
        "needs_search_enrichment": 5,
    }
    target_ids.sort(key=lambda oid: priority_order.get(analysis_map.get(oid, {}).get("failure_type", ""), 99))

    target_ids = target_ids[:max_orgs]

    new_contacts: list[FootballContact] = []
    resolved_orgs: list[dict[str, str]] = []
    unresolved_orgs: list[dict[str, str]] = []
    resolution_log: list[dict[str, str]] = []
    all_sitemap_candidates: list[dict[str, str]] = []
    search_provider = pick_search_provider(provider)
    use_search = bool(search_provider)
    use_sitemap = True
    logger = logging.getLogger("football-contact-engine")

    orgs_loaded = [row_to_org(r) for r in all_orgs]

    def _checkpoint() -> None:
        merged = dedupe_contacts(existing_contacts + new_contacts)
        org_map_objs = {o.organization_id: o for o in orgs_loaded}
        for c in merged:
            verify_contact_row(c, org_map_objs.get(c.organization_id))
        write_csv(OUTPUT_CONTACTS, [c.to_row() for c in merged], CONTACT_FIELDNAMES)
        write_contact_lake(orgs_loaded, merged, [], [])
        write_csv(OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS, [c.to_row() for c in new_contacts], CONTACT_FIELDNAMES)
        write_csv(OUTPUT_RESOLVED_MANUAL_REVIEW_ORGANIZATIONS, resolved_orgs, RESOLVED_ORG_FIELDS)
        write_csv(OUTPUT_UNRESOLVED_ORGANIZATIONS, unresolved_orgs, UNRESOLVED_ORG_FIELDS)
        write_contact_resolution_log(resolution_log, OUTPUT_CONTACT_RESOLUTION_LOG)

    for i, org_id in enumerate(target_ids):
        if i > 0 and i % 10 == 0:
            logger.info("Resolve progress: %d/%d orgs, %d contacts so far", i, len(target_ids), len(new_contacts))
            _checkpoint()
        org_row = org_map.get(org_id, {})
        if not org_row:
            continue
        org = row_to_org(org_row)

        sitemap_cands: list[dict[str, str]] = []
        has_known_urls = bool(org.staff_url or org.contact_url or org.football_url or org.tryout_url)
        # Sitemap only for orgs with a real team site and no known contact paths
        if use_sitemap and not has_known_urls:
            base = org.website_url or org.football_url
            if base and not _is_league_directory(base):
                sitemap_cands = discover_sitemap_candidates(
                    base, organization_id=org.organization_id,
                    organization_name=org.organization_name, delay=delay,
                    max_urls=10,
                )
                all_sitemap_candidates.extend(sitemap_cands)

        search_url: Optional[str] = None
        # Search only after known/common path resolution would be empty for league-page orgs
        if use_search and search_provider and not has_known_urls:
            search_url = enrich_organization_from_search(org, provider=search_provider)

        result = _resolve_with_timeout(
            org,
            delay=delay,
            render_js=render_js,
            sitemap_candidates=sitemap_cands,
            search_url=search_url,
            max_crawl_urls=3 if has_known_urls else 4,
            timeout_sec=org_timeout_sec,
        )

        for entry in result.logs:
            resolution_log.append({
                "organization_id": org.organization_id,
                "organization_name": org.organization_name,
                "attempted_url": entry.url,
                "status": entry.status,
                "http_status": entry.http_status,
                "contacts_found": str(len(result.contacts) if entry.status == "ok" else 0),
                "failure_reason": result.failure_reason if not result.resolved else "",
                "resolution_method": "contact_resolution",
                "timestamp": entry.timestamp,
            })

        if result.resolved and result.contacts:
            new_contacts.extend(result.contacts)
            best_url = result.contacts[0].source_url
            resolved_orgs.append({
                "organization_id": org.organization_id,
                "organization_name": org.organization_name,
                "opportunity_level": org.opportunity_level,
                "contacts_resolved": str(len(result.contacts)),
                "best_source_url": best_url,
                "resolution_method": "contact_resolution",
                "resolved_at": utc_now_iso(),
            })
        else:
            unresolved_orgs.append({
                "organization_id": org.organization_id,
                "organization_name": org.organization_name,
                "opportunity_level": org.opportunity_level,
                "failure_reason": result.failure_reason,
                "website_url": org.website_url,
                "source_url": org.source_url,
                "attempted_url_count": str(len(result.attempted_urls)),
                "notes": f"candidates={len(result.candidate_urls)}",
            })

    # Write RC-7 outputs
    write_csv(OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS, [c.to_row() for c in new_contacts], CONTACT_FIELDNAMES)
    write_csv(OUTPUT_RESOLVED_MANUAL_REVIEW_ORGANIZATIONS, resolved_orgs, RESOLVED_ORG_FIELDS)
    write_csv(OUTPUT_UNRESOLVED_ORGANIZATIONS, unresolved_orgs, UNRESOLVED_ORG_FIELDS)
    write_contact_resolution_log(resolution_log, OUTPUT_CONTACT_RESOLUTION_LOG)

    if all_sitemap_candidates:
        write_csv(
            OUTPUT_SITEMAP_CONTACT_CANDIDATES, all_sitemap_candidates,
            ["organization_id", "organization_name", "candidate_url", "source_domain", "discovery_method"],
        )

    _write_unresolved_report(unresolved_orgs)

    # Merge into contact lake
    merged = dedupe_contacts(existing_contacts + new_contacts)
    org_map_objs = {o.organization_id: o for o in orgs_loaded}
    for c in merged:
        verify_contact_row(c, org_map_objs.get(c.organization_id))

    write_csv(OUTPUT_CONTACTS, [c.to_row() for c in merged], CONTACT_FIELDNAMES)
    write_contact_lake(orgs_loaded, merged, [], [])
    dedupe_stats = dedupe_contact_lake()
    rank_contact_lake()
    write_contact_coverage_dashboard(starting_contacts=len(existing_contacts))

    from .exports.google_sheets import export_google_sheets
    from .exports.nil_roster import export_nil_roster
    export_google_sheets()
    export_nil_roster()

    return {
        "analyzed": final_analysis_stats["targets"] or analysis_stats["targets"],
        "processed": len(target_ids),
        "resolved": len(resolved_orgs),
        "unresolved": len(unresolved_orgs),
        "new_contacts": len(new_contacts),
        "total_contacts": len(merged),
    }


def _is_league_directory(url: str) -> bool:
    lower = url.lower()
    return any(p in lower for p in ("/teams", "nfl.com/teams", "cfl.ca/teams", "theufl.com/teams", "goifl.com/teams"))


def _write_unresolved_report(unresolved: list[dict[str, str]]) -> None:
    counts = Counter(r.get("failure_reason", "unknown") for r in unresolved)
    lines = [
        "# Unresolved Organizations Report",
        "",
        f"Total unresolved: **{len(unresolved)}**",
        "",
        "## Failure reasons",
        "",
    ]
    for reason, count in counts.most_common(20):
        lines.append(f"- **{reason}**: {count}")
    lines.extend([
        "",
        "## Blockers by source type",
        "",
        "Many unresolved orgs point to league directory pages (NFL/CFL/UFL/IFL teams index)",
        "rather than team-specific sites. Resolution requires team website_url populated.",
        "",
    ])
    OUTPUT_UNRESOLVED_FAILURE_REPORT.write_text("\n".join(lines), encoding="utf-8")


def _resolve_with_timeout(
    org: FootballOrganization,
    *,
    delay: float,
    render_js: bool,
    sitemap_candidates: list[dict[str, str]],
    search_url: Optional[str],
    max_crawl_urls: int,
    timeout_sec: int,
) -> ResolutionResult:
    with ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(
            resolve_contact_paths_for_organization,
            org,
            delay=delay,
            render_js=render_js,
            sitemap_candidates=sitemap_candidates,
            search_url=search_url,
            max_crawl_urls=max_crawl_urls,
        )
        try:
            return future.result(timeout=timeout_sec)
        except FuturesTimeoutError:
            return ResolutionResult(
                organization_id=org.organization_id,
                organization_name=org.organization_name,
                resolved=False,
                failure_reason="fetch timeout",
            )
