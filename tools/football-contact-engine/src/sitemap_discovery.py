"""Sitemap-based contact URL discovery."""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from typing import Optional
from urllib.parse import urljoin, urlparse

from .http_client import fetch_url, robots_allowed, source_domain

SITEMAP_KEYWORDS = frozenset({
    "football", "coaches", "staff", "contact", "recruit", "questionnaire",
    "camp", "tryout", "registration", "flag", "tackle", "team", "club",
    "federation", "league",
})

SITEMAP_NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}


def _extract_sitemap_urls_from_robots(robots_text: str, origin: str) -> list[str]:
    urls: list[str] = []
    for line in robots_text.splitlines():
        if line.lower().startswith("sitemap:"):
            url = line.split(":", 1)[1].strip()
            if url:
                urls.append(url if url.startswith("http") else urljoin(origin + "/", url))
    return urls


def _parse_sitemap_xml(xml_text: str, base_url: str) -> tuple[list[str], list[str]]:
    """Return (page_urls, nested_sitemap_urls)."""
    page_urls: list[str] = []
    nested: list[str] = []
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return page_urls, nested

    tag = root.tag.lower()
    if tag.endswith("sitemapindex"):
        for loc in root.findall(".//sm:loc", SITEMAP_NS) + root.findall(".//loc"):
            if loc.text:
                nested.append(loc.text.strip())
    elif tag.endswith("urlset"):
        for loc in root.findall(".//sm:loc", SITEMAP_NS) + root.findall(".//loc"):
            if loc.text:
                page_urls.append(loc.text.strip())
    return page_urls, nested


def _url_matches_keywords(url: str) -> bool:
    lower = url.lower()
    return any(kw in lower for kw in SITEMAP_KEYWORDS)


def discover_sitemap_candidates(
    base_url: str,
    *,
    organization_id: str = "",
    organization_name: str = "",
    delay: float = 0,
    max_urls: int = 50,
) -> list[dict[str, str]]:
    """Discover contact-relevant URLs from sitemap.xml and robots.txt."""
    if not base_url:
        return []

    parsed = urlparse(base_url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    domain = source_domain(base_url)
    candidates: list[dict[str, str]] = []
    seen: set[str] = set()

    def add_candidate(url: str, source: str) -> None:
        key = url.lower().rstrip("/")
        if key in seen or not _url_matches_keywords(url):
            return
        seen.add(key)
        candidates.append({
            "organization_id": organization_id,
            "organization_name": organization_name,
            "candidate_url": url,
            "source_domain": domain,
            "discovery_method": source,
        })

    sitemap_urls: list[str] = [
        urljoin(origin + "/", "sitemap.xml"),
        urljoin(origin + "/", "sitemap_index.xml"),
    ]

    robots_url = urljoin(origin + "/", "robots.txt")
    if robots_allowed(robots_url):
        robots_fetch = fetch_url(robots_url, delay=delay)
        if robots_fetch.text:
            sitemap_urls.extend(_extract_sitemap_urls_from_robots(robots_fetch.text, origin))

    to_process = list(dict.fromkeys(sitemap_urls))
    processed_sitemaps: set[str] = set()

    while to_process and len(candidates) < max_urls:
        sm_url = to_process.pop(0)
        if sm_url in processed_sitemaps:
            continue
        processed_sitemaps.add(sm_url)
        if not robots_allowed(sm_url):
            continue
        fetch = fetch_url(sm_url, delay=delay)
        if not fetch.text:
            continue
        page_urls, nested = _parse_sitemap_xml(fetch.text, sm_url)
        for nested_url in nested:
            if nested_url not in processed_sitemaps:
                to_process.append(nested_url)
        for page_url in page_urls:
            add_candidate(page_url, "sitemap_xml")
            if len(candidates) >= max_urls:
                break

    return candidates
