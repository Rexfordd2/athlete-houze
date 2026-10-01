"""Contact resolution pipeline — convert organizations into public contact paths."""

from __future__ import annotations

import re
import uuid
from dataclasses import dataclass, field
from typing import Optional
from urllib.parse import urljoin, urlparse

from .confidence import score_contact, score_opportunity
from .http_client import fetch_url, probe_url, robots_allowed, source_domain
from .parsers.contact_parser import parse_html_contacts
from .sitemap_discovery import discover_sitemap_candidates
from .types import FootballContact, FootballOpportunity, FootballOrganization, RunLogEntry, utc_now_iso
from .verification import verify_contact_row

# Common path templates by org category
COLLEGE_PATHS = [
    "/sports/football/coaches", "/sports/football/roster/coaches",
    "/sports/fball/coaches", "/sports/m-footbl/coaches",
    "/sports/football/staff", "/staff-directory", "/staff",
    "/athletics/staff-directory", "/recruits", "/recruiting",
    "/recruiting-questionnaire", "/questionnaire", "/camps", "/football/camps",
    "/sports/football", "/contact", "/sports/football/contact",
]

HIGH_SCHOOL_PATHS = [
    "/athletics", "/athletics/football", "/sports/football", "/football",
    "/coaches", "/staff", "/contact", "/directory", "/athletic-department",
]

YOUTH_FLAG_PATHS = [
    "/leagues", "/find-a-league", "/registration", "/register", "/contact",
    "/about", "/staff", "/locations", "/programs/flag-football",
    "/flag-football", "/football",
]

SEMI_PRO_PATHS = [
    "/teams", "/clubs", "/contact", "/tryouts", "/join", "/registration",
    "/staff", "/coaches", "/about", "/federation", "/national-team",
    "/team/football-operations", "/community/tryouts",
]

CONTACT_URL_CLASSIFIERS = {
    "coaches": "football_staff_directory",
    "staff": "staff_directory",
    "contact": "team_contact_form",
    "recruit": "recruiting_questionnaire",
    "questionnaire": "recruiting_questionnaire",
    "camp": "camps_tryout_form",
    "tryout": "tryout_registration",
    "registration": "league_registration",
    "football": "football_staff_directory",
}


@dataclass
class CandidateContactPath:
    url: str
    path_type: str
    source_method: str
    score: int = 0
    page_text: str = ""


@dataclass
class ResolutionResult:
    organization_id: str
    organization_name: str
    contacts: list[FootballContact] = field(default_factory=list)
    opportunities: list[FootballOpportunity] = field(default_factory=list)
    logs: list[RunLogEntry] = field(default_factory=list)
    resolved: bool = False
    failure_reason: str = ""
    attempted_urls: list[str] = field(default_factory=list)
    candidate_urls: list[str] = field(default_factory=list)


def _base_urls(org: FootballOrganization) -> list[str]:
    bases: list[str] = []
    for url in (org.website_url, org.football_url, org.source_url):
        if url and url not in bases:
            parsed = urlparse(url)
            if parsed.scheme and parsed.netloc:
                origin = f"{parsed.scheme}://{parsed.netloc}"
                if origin not in bases:
                    bases.append(origin)
                if url not in bases:
                    bases.append(url.rstrip("/"))
    return bases


def _paths_for_org(org: FootballOrganization) -> list[str]:
    level = org.opportunity_level
    org_type = org.organization_type
    if level.startswith("college") or org_type == "college":
        return COLLEGE_PATHS
    if level == "high_school" or org_type == "high_school":
        return HIGH_SCHOOL_PATHS
    if level in ("flag_youth", "flag_adult", "youth", "adult_recreational") or org.football_type == "flag":
        return YOUTH_FLAG_PATHS
    return SEMI_PRO_PATHS


def classify_contact_url(url: str, page_text: str = "") -> str:
    lower = url.lower()
    combined = lower + " " + page_text.lower()[:2000]
    for keyword, path_type in CONTACT_URL_CLASSIFIERS.items():
        if keyword in combined:
            return path_type
    if "operations" in combined:
        return "football_operations"
    if "athletic" in combined:
        return "general_athletics"
    return "unknown"


def find_candidate_contact_urls(org: FootballOrganization) -> list[CandidateContactPath]:
    """Build candidate contact URLs from known fields and common paths."""
    candidates: list[CandidateContactPath] = []
    seen: set[str] = set()

    def add(url: str, method: str, score: int) -> None:
        key = url.lower().rstrip("/")
        if not url or key in seen:
            return
        seen.add(key)
        candidates.append(CandidateContactPath(url=url, path_type="unknown", source_method=method, score=score))

    # Priority 1: known URL fields
    field_priority = [
        ("staff_url", 100), ("football_url", 95), ("contact_url", 90),
        ("tryout_url", 85), ("registration_url", 80), ("recruiting_url", 88),
        ("camps_url", 75), ("website_url", 60),
    ]
    for field_name, score in field_priority:
        url = getattr(org, field_name, "")
        if url:
            add(url, f"known_{field_name}", score)

    has_known = any(getattr(org, f, "") for f in (
        "staff_url", "football_url", "contact_url", "tryout_url",
        "registration_url", "recruiting_url", "camps_url",
    ))

    # Priority 2: common path discovery (limit when known URLs already exist)
    bases = _base_urls(org)[:2]
    paths = _paths_for_org(org)
    if has_known:
        paths = paths[:6]
    for base in bases:
        for path in paths:
            full = urljoin(base.rstrip("/") + "/", path.lstrip("/"))
            add(full, "common_path", 50)

    # Priority 3: website_url/contact, website_url/staff, etc. (origin only)
    for base in bases[:1]:
        for suffix in ("/contact", "/staff", "/coaches", "/football"):
            add(urljoin(base.rstrip("/") + "/", suffix.lstrip("/")), "website_suffix", 55)

    return candidates


def rank_candidate_contact_paths(candidates: list[CandidateContactPath]) -> list[CandidateContactPath]:
    """Rank candidates by score and path type relevance."""
    type_rank = {
        "football_staff_directory": 90, "staff_directory": 85,
        "recruiting_questionnaire": 80, "team_contact_form": 70,
        "tryout_registration": 65, "football_operations": 75,
        "general_athletics": 40, "unknown": 20,
    }
    for c in candidates:
        c.score += type_rank.get(c.path_type, 0)
    return sorted(candidates, key=lambda c: -c.score)


def extract_contact_paths(
    html: str,
    page_url: str,
    org: FootballOrganization,
    path_hint: str = "",
) -> tuple[list[FootballContact], list[FootballOpportunity]]:
    contacts, opps = parse_html_contacts(
        html, page_url=page_url, organization_id=org.organization_id,
        organization_name=org.organization_name, organization_type=org.organization_type,
        football_type=org.football_type, opportunity_level=org.opportunity_level,
        country=org.country, state_province=org.state_province, city=org.city,
        source_official=org.source_official,
    )
    path_type = path_hint or classify_contact_url(page_url, html)
    for c in contacts:
        if not c.contact_path_type or c.contact_path_type == "unknown":
            c.contact_path_type = path_type
        c.confidence = score_contact(c)
        c.notes = f"{c.notes} · resolution_method={path_hint or 'crawl'}".strip(" ·")
        verify_contact_row(c, org)
    for o in opps:
        o.confidence = score_opportunity(o)
    return contacts, opps


def _log(logs: list[RunLogEntry], org_id: str, url: str, status: str, message: str = "", http_status: str = "") -> None:
    logs.append(RunLogEntry(
        command="resolve-contact",
        source_id=org_id,
        url=url,
        status=status,
        http_status=http_status,
        message=message,
    ))


def resolve_contact_paths_for_organization(
    org: FootballOrganization,
    *,
    delay: float = 0,
    render_js: bool = False,
    sitemap_candidates: Optional[list[dict[str, str]]] = None,
    search_url: Optional[str] = None,
    max_crawl_urls: int = 15,
) -> ResolutionResult:
    """Attempt contact resolution for a single organization."""
    result = ResolutionResult(organization_id=org.organization_id, organization_name=org.organization_name)
    all_contacts: list[FootballContact] = []
    all_opps: list[FootballOpportunity] = []

    candidates = find_candidate_contact_urls(org)

    if sitemap_candidates:
        for row in sitemap_candidates:
            url = row.get("candidate_url", "")
            if url:
                candidates.append(CandidateContactPath(url=url, path_type="unknown", source_method="sitemap", score=45))

    if search_url:
        candidates.append(CandidateContactPath(url=search_url, path_type="unknown", source_method="search_enrichment", score=40))

    ranked = rank_candidate_contact_paths(candidates)
    result.candidate_urls = [c.url for c in ranked[:max_crawl_urls + 10]]

    crawled = 0
    for candidate in ranked:
        if crawled >= max_crawl_urls:
            break
        # Early stop once we have useful contact paths
        if len(all_contacts) >= 3:
            break
        url = candidate.url
        result.attempted_urls.append(url)

        if not robots_allowed(url):
            _log(result.logs, org.organization_id, url, "blocked", "robots_disallowed")
            continue

        if render_js:
            _log(result.logs, org.organization_id, url, "blocked", "js_render_not_available_locally")
            continue

        # Prefer known URLs; probe common paths lightly
        if candidate.source_method.startswith("known_") or candidate.source_method == "search_enrichment":
            fetch = fetch_url(url, delay=delay, render_js=render_js)
        else:
            probe = probe_url(url, delay=delay)
            if probe.blocked:
                _log(result.logs, org.organization_id, url, "blocked", probe.error)
                continue
            if probe.status_code >= 400:
                _log(result.logs, org.organization_id, url, "error", probe.error, str(probe.status_code))
                continue
            if probe.text:
                fetch = probe
            else:
                fetch = fetch_url(url, delay=delay)

        if fetch.blocked:
            _log(result.logs, org.organization_id, url, "blocked", fetch.error)
            continue
        if not fetch.text:
            _log(result.logs, org.organization_id, url, "error", fetch.error or "empty", str(fetch.status_code))
            continue

        crawled += 1
        path_type = classify_contact_url(url, fetch.text)
        candidate.path_type = path_type
        contacts, opps = extract_contact_paths(fetch.text, url, org, path_hint=path_type)
        # Cap noisy page extractions
        contacts = contacts[:25]
        opps = opps[:10]
        _log(result.logs, org.organization_id, url, "ok", f"contacts={len(contacts)}", str(fetch.status_code))
        all_contacts.extend(contacts)
        all_opps.extend(opps)

    if all_contacts:
        result.contacts = all_contacts[:40]
        result.opportunities = all_opps[:15]
        result.resolved = True
        return result

    # Determine failure reason
    result.failure_reason = _determine_failure_reason(org, result.attempted_urls, result.logs)
    return result


def _determine_failure_reason(
    org: FootballOrganization,
    attempted: list[str],
    logs: list[RunLogEntry],
) -> str:
    if not org.website_url and not org.football_url and not org.staff_url:
        if not org.source_url or "teams" in org.source_url.lower():
            return "general_league_page_only"
        return "missing_website_url"

    if not org.football_url and org.website_url:
        return "missing_football_url"

    if not org.contact_url and not org.staff_url:
        if org.tryout_url or org.registration_url:
            return "youth/flag registration page only"
        return "missing_contact_url"

    blocked = sum(1 for l in logs if l.status == "blocked")
    errors_404 = sum(1 for l in logs if "404" in l.http_status or "http_404" in l.message)
    if blocked > 0 and blocked >= len(attempted) // 2:
        return "robots blocked"
    if errors_404 > len(attempted) // 2:
        return "404 / dead URL"

    js_blocked = sum(1 for l in logs if "js_render" in l.message)
    if js_blocked > 0:
        return "JS required"

    if not attempted:
        return "source exists but not crawled"

    if org.opportunity_level == "high_school" and not org.staff_url:
        return "high school page unclear"

    if org.country and org.country not in ("US", "CA", "") and org.opportunity_level.startswith("international"):
        return "international language uncertainty"

    return "needs search enrichment"


CONTACT_RESOLUTION_LOG_FIELDS = [
    "organization_id", "organization_name", "attempted_url", "status",
    "http_status", "contacts_found", "failure_reason", "resolution_method", "timestamp",
]


def write_contact_resolution_log(log_rows: list[dict[str, str]], path) -> None:
    from .csv_io import write_csv
    write_csv(path, log_rows, CONTACT_RESOLUTION_LOG_FIELDS)
