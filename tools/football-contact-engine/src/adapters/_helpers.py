"""Shared adapter helpers."""

from __future__ import annotations

import re
import uuid
from typing import Optional
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from ..confidence import score_organization
from ..http_client import fetch_url, source_domain
from ..types import (
    AdapterResult,
    FootballContact,
    FootballOpportunity,
    FootballOrganization,
    ManualReviewRow,
    RunLogEntry,
    utc_now_iso,
)


def slug_id(prefix: str, name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40]
    return f"{prefix}-{slug or uuid.uuid4().hex[:8]}"


def make_org(
    source: dict[str, str],
    name: str,
    *,
    org_type: str = "team",
    website_url: str = "",
    source_url: str = "",
    discovery_method: str = "",
    country: str = "",
    state_province: str = "",
    city: str = "",
    staff_url: str = "",
    contact_url: str = "",
    football_url: str = "",
    tryout_url: str = "",
    registration_url: str = "",
    recruiting_url: str = "",
    camps_url: str = "",
    notes: str = "",
) -> FootballOrganization:
    org = FootballOrganization(
        organization_id=slug_id(source.get("source_id", "org"), name),
        organization_name=name,
        organization_type=org_type,
        football_type=source.get("football_type", "unknown"),
        opportunity_level=source.get("opportunity_level", "unknown"),
        governing_body=source.get("source_name", ""),
        league_name=source.get("source_name", ""),
        country=country or source.get("country", ""),
        region=source.get("region", ""),
        state_province=state_province,
        city=city,
        website_url=website_url,
        football_url=football_url,
        staff_url=staff_url,
        contact_url=contact_url,
        tryout_url=tryout_url,
        registration_url=registration_url,
        recruiting_url=recruiting_url,
        camps_url=camps_url,
        source_url=source_url or website_url,
        source_type=source.get("source_category", ""),
        source_official=source.get("official_source", "true").lower() == "true",
        discovery_method=discovery_method or source.get("adapter_name", ""),
        last_verified_at=utc_now_iso(),
        notes=notes,
    )
    org.confidence = score_organization(org)
    return org


def fetch_and_log(
    result: AdapterResult,
    *,
    command: str,
    source_id: str,
    url: str,
    delay: float = 0,
    render_js: bool = False,
):
    fetch = fetch_url(url, delay=delay, render_js=render_js)
    result.logs.append(
        RunLogEntry(
            command=command,
            source_id=source_id,
            url=url,
            status="blocked" if fetch.blocked else ("ok" if fetch.text else "error"),
            http_status=str(fetch.status_code or ""),
            message=fetch.error or "fetched",
            duration_ms=str(fetch.duration_ms),
        )
    )
    return fetch


def add_manual_review(
    result: AdapterResult,
    *,
    attempted_url: str,
    source_id: str,
    organization_name: str = "",
    reason: str,
    category: str = "discovery",
    notes: str = "",
) -> None:
    result.manual_reviews.append(
        ManualReviewRow(
            review_id=f"mr-{uuid.uuid4().hex[:10]}",
            attempted_url=attempted_url,
            source_id=source_id,
            organization_name=organization_name,
            reason=reason,
            category=category,
            notes=notes,
        )
    )


def parse_links_from_html(
    html: str,
    base_url: str,
    *,
    link_pattern: Optional[str] = None,
    max_items: int = 50,
) -> list[tuple[str, str]]:
    soup = BeautifulSoup(html, "lxml")
    items: list[tuple[str, str]] = []
    seen: set[str] = set()
    for a in soup.find_all("a", href=True):
        href = a["href"]
        if href.startswith("#") or href.startswith("javascript:"):
            continue
        full = urljoin(base_url, href)
        text = a.get_text(" ", strip=True)
        if not text or len(text) < 2:
            continue
        if link_pattern and not re.search(link_pattern, full, re.I):
            if link_pattern not in text.lower():
                continue
        key = full.lower()
        if key in seen:
            continue
        seen.add(key)
        items.append((text, full))
        if len(items) >= max_items:
            break
    return items
