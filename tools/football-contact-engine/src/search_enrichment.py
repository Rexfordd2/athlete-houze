"""Search enrichment for organization discovery."""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from typing import Optional
from urllib.parse import urlparse

from .config import PREFERRED_SEARCH_DOMAINS, REJECTED_SEARCH_DOMAINS, get_env
from .types import FootballOrganization, ManualReviewRow, RunLogEntry, utc_now_iso

# General search templates
SEARCH_TEMPLATES = [
    '"{name}" football contact official',
    '"{name}" football staff official',
    '"{name}" tryouts football official',
    '"{name}" registration football official',
    '"{name}" contact football league',
    'site:{domain} football contact',
    'site:{domain} football staff',
    'site:{domain} tryouts',
    'site:{domain} registration',
    '"{name}" teams official',
    '"{name}" football recruiting questionnaire',
    '"{city}" adult flag football league',
    '"{country}" American football federation clubs',
]

COLLEGE_TEMPLATES = [
    '"{name}" football coaches athletics',
    '"{name}" football recruiting questionnaire',
    '"{name}" football camps athletics',
    'site:{domain} football coaches',
]

HIGH_SCHOOL_TEMPLATES = [
    '"{name}" football coach contact',
    '"{name}" athletics football contact',
    '"{name}" athletic director contact',
]

YOUTH_FLAG_TEMPLATES = [
    '"{name}" flag football registration contact',
    '"{name}" youth football contact',
    '"{city}" flag football league contact',
]

INTERNATIONAL_TEMPLATES = [
    '"{country}" American football federation contact',
    '"{name}" American football club contact',
    '"{name}" flag football contact',
]


def _org_domain(org: FootballOrganization) -> str:
    for url in (org.website_url, org.football_url, org.source_url):
        if url:
            try:
                return urlparse(url).netloc.replace("www.", "")
            except Exception:
                pass
    return ""


def build_search_queries_for_org(org: FootballOrganization) -> list[str]:
    """Build search queries tailored to organization type."""
    name = org.organization_name
    city = org.city or "local"
    country = org.country or "international"
    domain = _org_domain(org)
    queries: list[str] = []

    level = org.opportunity_level
    if level.startswith("college"):
        templates = COLLEGE_TEMPLATES + SEARCH_TEMPLATES[:6]
    elif level == "high_school":
        templates = HIGH_SCHOOL_TEMPLATES + SEARCH_TEMPLATES[:4]
    elif level in ("flag_youth", "flag_adult", "youth"):
        templates = YOUTH_FLAG_TEMPLATES + SEARCH_TEMPLATES[:4]
    elif level.startswith("international"):
        templates = INTERNATIONAL_TEMPLATES + SEARCH_TEMPLATES[:4]
    else:
        templates = SEARCH_TEMPLATES

    for tmpl in templates[:8]:
        try:
            q = tmpl.format(name=name, city=city, country=country, domain=domain or name)
            if q not in queries:
                queries.append(q)
        except KeyError:
            continue
    return queries


def build_search_query(name: str, *, city: str = "", country: str = "") -> str:
    template = SEARCH_TEMPLATES[hash(name) % len(SEARCH_TEMPLATES)]
    domain = ""
    return template.format(name=name, city=city or "local", country=country or "international", domain=domain or name)


def pick_search_provider(provider: str = "auto") -> str:
    """Pick first available search provider."""
    if provider != "auto":
        return provider
    if get_env("BING_SEARCH_API_KEY"):
        return "bing"
    if get_env("SERPAPI_API_KEY"):
        return "serpapi"
    if get_env("TAVILY_API_KEY"):
        return "tavily"
    return ""


def enrich_organization_from_search(
    org: FootballOrganization,
    *,
    provider: str = "auto",
) -> Optional[str]:
    """Search for best official contact URL for an organization. Returns URL or None."""
    prov = pick_search_provider(provider)
    if not prov:
        return None
    search_fn = {"bing": search_bing, "serpapi": search_serpapi, "tavily": search_tavily}.get(prov, search_bing)
    queries = build_search_queries_for_org(org)
    best_url: Optional[str] = None
    best_score = 0
    for query in queries[:3]:
        results = search_fn(query)
        for r in results:
            sc = score_search_result(r.get("url", ""), r.get("title", ""))
            if sc > best_score:
                best_score = sc
                best_url = r.get("url", "")
        if best_score >= 70:
            break
    if best_url and best_score >= 50 and not is_rejected_domain(best_url):
        return best_url
    return None


def is_rejected_domain(url: str) -> bool:
    lower = url.lower()
    return any(domain in lower for domain in REJECTED_SEARCH_DOMAINS)


def score_search_result(url: str, title: str = "") -> int:
    if is_rejected_domain(url):
        return 0
    score = 30
    lower = url.lower()
    if any(d in lower for d in PREFERRED_SEARCH_DOMAINS):
        score += 40
    if "football" in lower or "athletics" in lower:
        score += 20
    if "official" in title.lower():
        score += 10
    return min(score, 100)


def search_bing(query: str, *, count: int = 5) -> list[dict[str, str]]:
    api_key = get_env("BING_SEARCH_API_KEY")
    if not api_key:
        return []
    params = urllib.parse.urlencode({"q": query, "count": count})
    req = urllib.request.Request(
        f"https://api.bing.microsoft.com/v7.0/search?{params}",
        headers={"Ocp-Apim-Subscription-Key": api_key},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode())
        results = []
        for item in data.get("webPages", {}).get("value", []):
            results.append({"url": item.get("url", ""), "title": item.get("name", ""), "snippet": item.get("snippet", "")})
        return results
    except Exception:
        return []


def search_serpapi(query: str, *, count: int = 5) -> list[dict[str, str]]:
    api_key = get_env("SERPAPI_API_KEY")
    if not api_key:
        return []
    params = urllib.parse.urlencode({"q": query, "api_key": api_key, "num": count})
    try:
        with urllib.request.urlopen(f"https://serpapi.com/search.json?{params}", timeout=15) as resp:
            data = json.loads(resp.read().decode())
        return [{"url": r.get("link", ""), "title": r.get("title", ""), "snippet": r.get("snippet", "")} for r in data.get("organic_results", [])]
    except Exception:
        return []


def search_tavily(query: str, *, count: int = 5) -> list[dict[str, str]]:
    api_key = get_env("TAVILY_API_KEY")
    if not api_key:
        return []
    payload = json.dumps({"api_key": api_key, "query": query, "max_results": count}).encode()
    req = urllib.request.Request("https://api.tavily.com/search", data=payload, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode())
        return [{"url": r.get("url", ""), "title": r.get("title", ""), "snippet": r.get("content", "")} for r in data.get("results", [])]
    except Exception:
        return []


def enrich_from_search(
    rows: list[dict[str, str]],
    *,
    provider: str = "bing",
) -> tuple[list[dict[str, str]], list[ManualReviewRow], list[RunLogEntry]]:
    enriched: list[dict[str, str]] = []
    reviews: list[ManualReviewRow] = []
    logs: list[RunLogEntry] = []
    search_fn = {"bing": search_bing, "serpapi": search_serpapi, "tavily": search_tavily}.get(provider, search_bing)

    if not any(get_env(k) for k in ("BING_SEARCH_API_KEY", "SERPAPI_API_KEY", "TAVILY_API_KEY")):
        for row in rows:
            reviews.append(
                ManualReviewRow(
                    review_id=f"se-{hash(row.get('organization_name', '')) % 100000}",
                    attempted_url=row.get("attempted_url", row.get("source_url", "")),
                    organization_name=row.get("organization_name", ""),
                    reason="search_api_unavailable",
                    category="search_enrichment",
                    notes="No search API key configured; skipped live enrichment",
                )
            )
        logs.append(RunLogEntry(command="search-enrich", status="skipped", message="no_api_keys"))
        return enriched, reviews, logs

    for row in rows:
        name = row.get("organization_name") or row.get("source_name") or ""
        if not name:
            continue
        query = build_search_query(name, city=row.get("city", ""), country=row.get("country", ""))
        results = search_fn(query)
        logs.append(RunLogEntry(command="search-enrich", url=query, status="ok" if results else "empty", message=f"provider={provider}"))
        best: Optional[dict[str, str]] = None
        best_score = 0
        for r in results:
            sc = score_search_result(r.get("url", ""), r.get("title", ""))
            if sc > best_score:
                best_score = sc
                best = r
        if not best or best_score < 50:
            reviews.append(
                ManualReviewRow(
                    review_id=f"se-{hash(name) % 100000}",
                    attempted_url=row.get("attempted_url", ""),
                    organization_name=name,
                    reason="no_official_match",
                    category="search_enrichment",
                    notes=f"Best score={best_score}",
                )
            )
            continue
        if is_rejected_domain(best["url"]):
            reviews.append(
                ManualReviewRow(
                    review_id=f"se-rej-{hash(name) % 100000}",
                    attempted_url=best["url"],
                    organization_name=name,
                    reason="rejected_domain",
                    category="search_enrichment",
                )
            )
            continue
        enriched.append({
            **row,
            "enriched_url": best["url"],
            "enriched_title": best.get("title", ""),
            "enrichment_score": str(best_score),
            "enriched_at": utc_now_iso(),
        })
    return enriched, reviews, logs
