"""Recursive official-site organization discovery."""

from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import urljoin, urlparse

from .adapters import get_adapter
from .config import OUTPUT_DISCOVERY_MANUAL_REVIEW, OUTPUT_DISCOVERY_RUN_LOG, OUTPUT_ORGS, ensure_dirs
from .csv_io import DISCOVERY_LOG_FIELDNAMES, MANUAL_REVIEW_FIELDNAMES, ORG_FIELDNAMES, read_csv, write_csv
from .pipeline import dedupe_orgs, merge_results
from .registry import filter_sources_by_scope, load_source_registry
from .types import FootballOrganization, ManualReviewRow, RunLogEntry, utc_now_iso

ORG_LINK_PATTERNS = re.compile(
    r"(team|club|school|college|university|league|federation|football|roster|directory|register|tryout|staff|contact)",
    re.I,
)


def _extract_org_links(html: str, base_url: str, parent: FootballOrganization) -> list[dict[str, str]]:
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(html, "lxml")
    found: list[dict[str, str]] = []
    seen: set[str] = set()
    base_host = urlparse(base_url).netloc

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if href.startswith("#") or href.startswith("mailto:") or href.startswith("tel:"):
            continue
        full = urljoin(base_url, href)
        parsed = urlparse(full)
        if parsed.netloc and parsed.netloc != base_host:
            continue
        text = (a.get_text() or "").strip()
        if not ORG_LINK_PATTERNS.search(full + " " + text):
            continue
        if full in seen:
            continue
        seen.add(full)
        name = text or full.split("/")[-1].replace("-", " ").title()
        if len(name) < 3:
            continue
        found.append({
            "url": full,
            "name": name[:120],
            "parent_id": parent.organization_id,
        })
    return found[:20]


def _org_from_link(link: dict[str, str], parent: FootballOrganization, depth: int) -> FootballOrganization:
    slug = re.sub(r"[^a-z0-9]+", "-", link["name"].lower())[:40]
    return FootballOrganization(
        organization_id=f"disc-{slug}-{depth}",
        organization_name=link["name"],
        organization_type="unknown",
        football_type=parent.football_type,
        opportunity_level=parent.opportunity_level,
        country=parent.country,
        region=parent.region,
        website_url=link["url"],
        source_url=link["url"],
        source_type="discovered_link",
        source_official=parent.source_official,
        discovery_method=f"recursive_depth_{depth}",
        notes=f"Discovered from {parent.organization_name}",
    )


def discover_organizations(
    *,
    scope: str = "all",
    depth: int = 2,
    delay: float = 0,
    render_js: bool = False,
    max_sources: int = 20,
) -> dict[str, int]:
    ensure_dirs()
    from .adapters._helpers import fetch_and_log
    from .types import AdapterResult

    sources = filter_sources_by_scope(load_source_registry(), scope)[:max_sources]
    result = AdapterResult()
    discovery_log: list[dict[str, str]] = []
    manual_reviews: list[ManualReviewRow] = []

    for source in sources:
        adapter = get_adapter(source.get("adapter_name", ""))
        seed_result = adapter.discover(source, delay=delay, render_js=render_js, max_items=30)
        result = merge_results(result, seed_result)
        discovery_log.append({
            "timestamp": utc_now_iso(),
            "depth": "0",
            "parent_org_id": source.get("source_id", ""),
            "discovered_url": source.get("directory_url", ""),
            "organization_name": source.get("source_name", ""),
            "organization_type": "source",
            "status": "ok",
            "message": f"Seeded {len(seed_result.organizations)} orgs",
        })

    current_orgs = list(result.organizations)
    for d in range(1, depth + 1):
        next_orgs: list[FootballOrganization] = []
        for org in current_orgs[:50]:
            url = org.website_url or org.football_url or org.source_url
            if not url:
                continue
            fetch_result = fetch_and_log(
                result,
                command="discover-organizations",
                source_id=org.organization_id,
                url=url,
                delay=delay,
                render_js=render_js,
            )
            if fetch_result.blocked:
                manual_reviews.append(ManualReviewRow(
                    attempted_url=url,
                    source_id=org.organization_id,
                    organization_name=org.organization_name,
                    reason="robots_blocked",
                    category="discovery",
                ))
                discovery_log.append({
                    "timestamp": utc_now_iso(),
                    "depth": str(d),
                    "parent_org_id": org.organization_id,
                    "discovered_url": url,
                    "organization_name": org.organization_name,
                    "organization_type": org.organization_type,
                    "status": "blocked",
                    "message": "robots.txt disallowed",
                })
                continue
            if not fetch_result.text:
                discovery_log.append({
                    "timestamp": utc_now_iso(),
                    "depth": str(d),
                    "parent_org_id": org.organization_id,
                    "discovered_url": url,
                    "organization_name": org.organization_name,
                    "organization_type": org.organization_type,
                    "status": "fetch_failed",
                    "message": fetch_result.error or "empty",
                })
                continue
            links = _extract_org_links(fetch_result.text, url, org)
            for link in links:
                child = _org_from_link(link, org, d)
                next_orgs.append(child)
                discovery_log.append({
                    "timestamp": utc_now_iso(),
                    "depth": str(d),
                    "parent_org_id": org.organization_id,
                    "discovered_url": link["url"],
                    "organization_name": link["name"],
                    "organization_type": "discovered",
                    "status": "ok",
                    "message": f"Found at depth {d}",
                })
        current_orgs = dedupe_orgs(next_orgs)
        result.organizations.extend(current_orgs)

    result.organizations = dedupe_orgs(result.organizations)
    result.manual_reviews.extend(manual_reviews)

    existing = read_csv(OUTPUT_ORGS)
    from .types import row_to_org
    existing_orgs = [row_to_org(r) for r in existing]
    all_orgs = dedupe_orgs(existing_orgs + result.organizations)

    write_csv(OUTPUT_ORGS, [o.to_row() for o in all_orgs], ORG_FIELDNAMES)
    write_csv(OUTPUT_DISCOVERY_RUN_LOG, discovery_log, DISCOVERY_LOG_FIELDNAMES)
    if manual_reviews:
        write_csv(OUTPUT_DISCOVERY_MANUAL_REVIEW, [r.to_row() for r in manual_reviews], MANUAL_REVIEW_FIELDNAMES)

    return {
        "discovered": len(result.organizations),
        "total_orgs": len(all_orgs),
        "log_entries": len(discovery_log),
        "manual_review": len(manual_reviews),
    }
