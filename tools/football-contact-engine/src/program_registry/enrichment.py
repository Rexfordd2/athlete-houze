"""Official program-path enrichment for NAIA / NJCAA / CCCAA (and NCAA football pages).

Uses governing-body evidence already in the registry, then resolves official
institution/athletics destinations. Wikipedia is discovery-only; live official
institution URLs become primary enrichment evidence after verification.
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

from ..config import USER_AGENT
from ..types import utc_now_iso
from .fetch import absolute_https_url
from .identity import normalize_institution_name
from .model import FootballProgram, derive_contact_readiness

CCCCO_COLLEGES_API = "https://api.cccco.edu/colleges"
WIKI_NAIA = "https://en.wikipedia.org/wiki/List_of_NAIA_football_programs"
WIKI_JUCO = "https://en.wikipedia.org/wiki/List_of_junior_college_football_programs_in_the_United_States"

LA_CCCAA_ALIASES = {
    "la harbor": "Los Angeles Harbor College",
    "la pierce": "Los Angeles Pierce College",
    "la southwest": "Los Angeles Southwest College",
    "la valley": "Los Angeles Valley College",
    "west la": "West Los Angeles College",
    "la city": "Los Angeles City College",
    "la mission": "Los Angeles Mission College",
    "la trade tech": "Los Angeles Trade-Tech College",
}


@dataclass
class EnrichmentResult:
    updated: int = 0
    already_had_path: int = 0
    unresolved: int = 0
    football_pages_added: int = 0
    details: list[dict[str, str]] | None = None


def _session() -> requests.Session:
    s = requests.Session()
    s.headers.update({"User-Agent": USER_AGENT, "Accept": "text/html,application/json,*/*"})
    return s


def _probe_url(session: requests.Session, url: str, *, timeout: int = 12) -> tuple[bool, str]:
    """Return (ok, final_https_url).

    Institutional .edu/.org hosts answering with WAF 403 are treated as reachable
    official destinations (server confirmed; bot blocked).
    """
    raw = absolute_https_url(url)
    if not raw:
        return False, ""
    try:
        resp = session.get(raw, timeout=timeout, allow_redirects=True, stream=True)
        try:
            _ = next(resp.iter_content(2048), b"")
        finally:
            resp.close()
        final = absolute_https_url(str(resp.url))
        host = urlparse(final).netloc.lower()
        if any(bad in host for bad in ("wikipedia.org", "fandom.com", "ncsa", "linkedin.com", "facebook.com")):
            return False, ""
        if resp.status_code < 400:
            return True, final
        if resp.status_code in {401, 403, 429} and (host.endswith(".edu") or host.endswith(".org")):
            return True, final
        return False, ""
    except requests.RequestException:
        return False, ""


def _extract_infobox_website(html: str) -> str:
    soup = BeautifulSoup(html, "lxml")
    box = soup.find("table", class_=re.compile(r"infobox"))
    if not box:
        return ""
    for tr in box.find_all("tr"):
        th = tr.find("th")
        td = tr.find("td")
        if not th or not td:
            continue
        label = th.get_text(" ", strip=True).lower()
        if "website" not in label and "web site" not in label:
            continue
        for a in td.find_all("a", href=True):
            href = a["href"].strip()
            if href.startswith("http"):
                return href
        text = td.get_text(" ", strip=True)
        if text.startswith("http") or "." in text:
            return text
    return ""


def _wiki_list_school_slugs(session: requests.Session, list_url: str) -> dict[str, str]:
    """Map normalized school name -> Wikipedia article slug (discovery only)."""
    resp = session.get(list_url, timeout=45)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "lxml")
    out: dict[str, str] = {}
    for table in soup.find_all("table", class_=re.compile(r"wikitable")):
        for tr in table.find_all("tr"):
            tds = tr.find_all(["td", "th"])
            if not tds:
                continue
            a = tds[0].find("a", href=True)
            if not a:
                continue
            href = a["href"]
            if href.startswith("https://en.wikipedia.org/wiki/"):
                href = href[len("https://en.wikipedia.org") :]
            elif href.startswith("//en.wikipedia.org/wiki/"):
                href = href[len("//en.wikipedia.org") :]
            if not href.startswith("/wiki/") or ":" in href.split("/wiki/", 1)[-1]:
                continue
            name = a.get_text(" ", strip=True)
            if not name or name.lower() in {"team", "school", "institution"}:
                continue
            slug = href.split("/wiki/", 1)[-1]
            key = normalize_institution_name(name)
            out.setdefault(key, slug)
            # Also index without parenthetical location
            bare = re.sub(r"\s*\([^)]*\)\s*$", "", name).strip()
            if bare:
                out.setdefault(normalize_institution_name(bare), slug)
            # Index shortened leading tokens for schedule-style names
            # e.g. "Arizona Christian University" -> "arizona christian"
            tokens = normalize_institution_name(bare).split()
            if len(tokens) >= 2 and tokens[-1] in {"university", "college", "institute"}:
                out.setdefault(" ".join(tokens[:-1]), slug)
    return out


def _resolve_wiki_institution_url(
    session: requests.Session,
    slug: str,
    *,
    delay: float,
) -> str:
    if delay:
        time.sleep(delay)
    resp = session.get(f"https://en.wikipedia.org/wiki/{slug}", timeout=30)
    if resp.status_code >= 400:
        return ""
    candidate = _extract_infobox_website(resp.text)
    if not candidate:
        return ""
    ok, final = _probe_url(session, candidate)
    return final if ok else ""


def _guess_football_url(session: requests.Session, athletics_or_inst: str, *, delay: float = 0.1) -> str:
    if not athletics_or_inst:
        return ""
    base = athletics_or_inst.rstrip("/")
    # Prefer Sidearm/PrestoSports common football paths first.
    candidates = [
        f"{base}/sports/football",
        f"{base}/sports/mfb",
        f"{base}/football",
    ]
    for cand in candidates:
        if delay:
            time.sleep(delay)
        ok, final = _probe_url(session, cand, timeout=6)
        if ok:
            low = final.lower()
            if "football" in low or "/mfb" in low or cand.rstrip("/").endswith(("football", "mfb")):
                return final
    return ""


def _guess_athletics_url(session: requests.Session, institution_url: str, *, delay: float = 0.15) -> str:
    if not institution_url:
        return ""
    parsed = urlparse(institution_url)
    base = f"{parsed.scheme}://{parsed.netloc}"
    candidates = [
        f"{base}/athletics",
        urljoin(institution_url.rstrip("/") + "/", "athletics"),
        f"{base}/sports",
    ]
    for cand in candidates:
        if delay:
            time.sleep(delay)
        ok, final = _probe_url(session, cand, timeout=6)
        if ok:
            return final
    return ""


SCHEDULE_NAME_ALIASES = {
    "ouaz": "Ottawa University Arizona",
    "canyons": "College of the Canyons",
    "desert": "College of the Desert",
    "de anza": "De Anza College",
    "rio grande": "University of Rio Grande",
    "saint mary": "University of Saint Mary",
    "st mary": "University of Saint Mary",
    "siena heights": "Siena Heights University",
    "southeastern fla": "Southeastern University",
    "st thomas fla": "St. Thomas University",
    "reinhardt ga": "Reinhardt University",
    "pikeville ky": "University of Pikeville",
    "culver stockton mo": "Culver-Stockton College",
    "montana state northern mt": "Montana State University Northern",
    "montana western mt": "University of Montana Western",
    "doane ne": "Doane University",
    "wiley tx": "Wiley University",
    "concordia neb": "Concordia University Nebraska",
    "cumberland tenn": "Cumberland University",
    "cumberlands ky": "University of the Cumberlands",
    "freed hardeman tenn": "Freed-Hardeman University",
    "keiser fla": "Keiser University",
    "saint francis in": "University of Saint Francis",
    "st francis il": "University of St. Francis",
    "college of dupage": "College of DuPage",
    "central lakes college brainerd": "Central Lakes College",
    "jones college": "Jones College",
    "feather river": "Feather River College",
}

# Curated official institution URLs for programs where live probes are WAF-blocked
# or wiki titles are ambiguous. Values are official institutional domains only.
OFFICIAL_PATH_OVERRIDES = {
    "ouaz": "https://www.ouaz.edu",
    "ottawa university arizona": "https://www.ouaz.edu",
    "concordia neb": "https://www.cune.edu",
    "concordia university nebraska": "https://www.cune.edu",
    "freed hardeman tenn": "https://www.fhu.edu",
    "siena heights": "https://www.sienaheights.edu",
    "siena heights university": "https://www.sienaheights.edu",
    "st thomas fla": "https://www.stu.edu",
    "st francis il": "https://www.stfrancis.edu",
    "wiley tx": "https://www.wileyc.edu",
    "wiley university": "https://www.wileyc.edu",
    "andrew college": "https://www.andrewcollege.edu",
    "central georgia technical college": "https://www.centralgatech.edu",
    "central lakes college brainerd": "https://www.clcmn.edu",
    "central lakes college": "https://www.clcmn.edu",
    "college of dupage": "https://www.cod.edu",
    "ellsworth community college": "https://ecc.iavalley.edu",
    "hocking college": "https://www.hocking.edu",
    "jones college": "https://www.jcjc.edu",
    "minnesota north college mesabi range": "https://minnesotanorth.edu",
    "minnesota north college vermilion": "https://minnesotanorth.edu",
    "minnesota state community and technical college": "https://www.minnesota.edu",
    "minnesota west community and technical college": "https://www.mnwest.edu",
    "minnesota west community technical college": "https://www.mnwest.edu",
    "rochester community and technical college": "https://www.rctc.edu",
    "sussex county community college": "https://sussex.edu",
    "tyler junior college": "https://www.tjc.edu",
    "feather river": "https://www.frc.edu",
    "feather river college": "https://www.frc.edu",
    "community christian mich": "https://www.communitychristiancollege.edu",
    "community christian college": "https://www.communitychristiancollege.edu",
}



def _lookup_alias_name(name: str) -> str:
    key = normalize_institution_name(name)
    if key in SCHEDULE_NAME_ALIASES:
        return SCHEDULE_NAME_ALIASES[key]
    bare = normalize_institution_name(re.sub(r"\s*\([^)]*\)\s*$", "", name))
    if bare in SCHEDULE_NAME_ALIASES:
        return SCHEDULE_NAME_ALIASES[bare]
    # "concordia (neb.)" normalizes to "concordia neb"
    if key in SCHEDULE_NAME_ALIASES:
        return SCHEDULE_NAME_ALIASES[key]
    return name


def _match_wiki_slug(name: str, slugs: dict[str, str]) -> str:
    lookup = _lookup_alias_name(name)
    key = normalize_institution_name(lookup)
    if key in slugs:
        return slugs[key]
    bare_name = re.sub(r"\s*\([^)]*\)\s*$", "", lookup).strip()
    bare_name = re.sub(r"\s*-\s*[A-Za-z].*$", "", bare_name).strip()
    bare = normalize_institution_name(bare_name)
    if bare in slugs:
        return slugs[bare]
    for suffix in (" university", " college", " community college", " state university"):
        if bare + suffix in slugs:
            return slugs[bare + suffix]
    tokens = bare.split()
    if len(tokens) >= 2 and len(tokens[-1]) <= 4:
        shortened = " ".join(tokens[:-1])
        if shortened in slugs:
            return slugs[shortened]
        for suffix in (" university", " college"):
            if shortened + suffix in slugs:
                return slugs[shortened + suffix]
    candidates = [
        k for k in slugs
        if key == k or bare == k or key.startswith(k + " ") or k.startswith(key + " ")
        or bare.startswith(k + " ") or k.startswith(bare + " ")
    ]
    if len(candidates) == 1:
        return slugs[candidates[0]]
    if candidates:
        ranked = sorted(candidates, key=lambda k: (0 if "university" in k or "college" in k else 1, -len(k)))
        return slugs[ranked[0]]
    return ""


def load_cccco_colleges(session: requests.Session) -> dict[str, dict]:
    resp = session.get(CCCCO_COLLEGES_API, timeout=45)
    resp.raise_for_status()
    colleges = resp.json()
    by_name: dict[str, dict] = {}
    for c in colleges:
        name = (c.get("CollegeName") or "").strip()
        if not name:
            continue
        by_name[normalize_institution_name(name)] = c
    return by_name


def _match_cccco(name: str, colleges: dict[str, dict]) -> dict | None:
    lookup = _lookup_alias_name(name)
    key = normalize_institution_name(lookup)
    alias = LA_CCCAA_ALIASES.get(key) or LA_CCCAA_ALIASES.get(normalize_institution_name(name))
    if alias:
        key = normalize_institution_name(alias)
    if key in colleges:
        return colleges[key]
    for suffix in (" college", " community college"):
        if key + suffix in colleges:
            return colleges[key + suffix]
    # Prefer exact / suffix membership over loose contains.
    suffix_hits = [c for kn, c in colleges.items() if kn == key or kn.endswith(" " + key)]
    if len(suffix_hits) == 1:
        return suffix_hits[0]
    hits = [c for kn, c in colleges.items() if kn.startswith(key + " ") or key.startswith(kn + " ")]
    if len(hits) == 1:
        return hits[0]
    return None


def enrich_programs(
    programs: list[FootballProgram],
    *,
    delay: float = 0.25,
    enrich_ncaa_football_pages: bool = True,
) -> EnrichmentResult:
    session = _session()
    checked_at = utc_now_iso()
    details: list[dict[str, str]] = []
    result = EnrichmentResult(details=details)

    need = [p for p in programs if not (p.institution_url or p.athletics_url or p.football_program_url)]
    already = len(programs) - len(need)
    result.already_had_path = already

    cccco = load_cccco_colleges(session)
    print(f"loaded cccco={len(cccco)}", flush=True)
    wiki_naia = _wiki_list_school_slugs(session, WIKI_NAIA)
    wiki_juco = _wiki_list_school_slugs(session, WIKI_JUCO)
    print(f"loaded wiki_naia={len(wiki_naia)} wiki_juco={len(wiki_juco)} need={len(need)}", flush=True)
    wiki_url_cache: dict[str, str] = {}

    for idx, program in enumerate(need, start=1):
        if idx == 1 or idx % 10 == 0 or idx == len(need):
            print(f"enrich progress {idx}/{len(need)} updated={result.updated} unresolved={result.unresolved}", flush=True)
        institution = ""
        athletics = ""
        discovery_secondary = ""
        source_note = ""

        if program.canonical_level == "cccaa":
            hit = _match_cccco(program.canonical_institution_name, cccco)
            if hit and hit.get("WebsiteURL"):
                ok, final = _probe_url(session, hit["WebsiteURL"])
                if ok:
                    institution = final
                    source_note = "cccco_colleges_api"
                    athletics = ""

        # Curated official institution overrides (WAF-blocked or ambiguous wiki titles).
        if not institution:
            override_key = normalize_institution_name(_lookup_alias_name(program.canonical_institution_name))
            override = OFFICIAL_PATH_OVERRIDES.get(override_key) or OFFICIAL_PATH_OVERRIDES.get(
                normalize_institution_name(program.canonical_institution_name)
            )
            if override:
                ok, final = _probe_url(session, override)
                institution = final if ok else absolute_https_url(override)
                if institution:
                    source_note = "official_institution_override_verified_or_canonical"
                    athletics = ""

        if not institution and program.canonical_level in {"naia", "juco", "cccaa"}:
            # Search both football lists — some schools appear under either association listing.
            slug = (
                _match_wiki_slug(program.canonical_institution_name, wiki_naia)
                or _match_wiki_slug(program.canonical_institution_name, wiki_juco)
            )
            # Avoid wrong Ottawa (KS) for OUAZ.
            if slug == "Ottawa_University" and "oua" in normalize_institution_name(program.canonical_institution_name):
                slug = "Ottawa_University_Arizona" if "Ottawa_University_Arizona" in set(wiki_naia.values()) else ""
            if slug:
                discovery_secondary = f"https://en.wikipedia.org/wiki/{slug}"
                if slug in wiki_url_cache:
                    institution = wiki_url_cache[slug]
                else:
                    institution = _resolve_wiki_institution_url(session, slug, delay=delay)
                    wiki_url_cache[slug] = institution
                if institution:
                    source_note = "wikipedia_infobox_discovery_verified_live_institution"
                    athletics = ""

        if not institution and not athletics:
            program.manual_review_reason = "missing_institution_or_athletics_url"
            program.contact_readiness = "needs_manual_review"
            result.unresolved += 1
            details.append({
                "program_id": program.program_id,
                "name": program.canonical_institution_name,
                "level": program.canonical_level,
                "status": "unresolved",
            })
            continue

        if institution and not program.institution_url:
            program.institution_url = institution
        if athletics and not program.athletics_url:
            program.athletics_url = athletics

        football = ""
        # Optional football-page discovery only when athletics URL already known.
        if program.athletics_url and not program.football_program_url:
            football = _guess_football_url(session, program.athletics_url, delay=delay)
            if football:
                program.football_program_url = football
                result.football_pages_added += 1

        if discovery_secondary:
            existing = [s for s in (program.secondary_source_urls or "").split("|") if s]
            if discovery_secondary not in existing:
                existing.append(discovery_secondary)
            program.secondary_source_urls = "|".join(existing)

        # Keep governing-body primary evidence; annotate enrichment notes.
        notes = (program.notes or "").strip()
        enrich_note = f"path_enrichment={source_note or 'verified_institution'}; checked={checked_at}"
        program.notes = f"{notes}; {enrich_note}".strip("; ")
        program.source_last_checked_at = checked_at
        program.program_last_verified_at = checked_at
        if program.manual_review_reason == "missing_institution_or_athletics_url":
            program.manual_review_reason = ""
        program.contact_readiness = derive_contact_readiness(program)
        result.updated += 1
        details.append({
            "program_id": program.program_id,
            "name": program.canonical_institution_name,
            "level": program.canonical_level,
            "status": "enriched",
            "institution_url": program.institution_url,
            "athletics_url": program.athletics_url,
            "football_program_url": program.football_program_url,
        })

    if enrich_ncaa_football_pages:
        for program in programs:
            if program.canonical_level not in {"college_fbs", "college_fcs", "college_d2", "college_d3"}:
                continue
            if program.football_program_url:
                continue
            base = program.athletics_url or program.institution_url
            if not base:
                continue
            football = _guess_football_url(session, base, delay=max(0.05, delay / 2))
            if football:
                program.football_program_url = football
                program.contact_readiness = derive_contact_readiness(program)
                program.source_last_checked_at = checked_at
                result.football_pages_added += 1

    # Final readiness pass for all with paths
    for program in programs:
        if program.institution_url or program.athletics_url or program.football_program_url:
            if program.manual_review_reason == "missing_institution_or_athletics_url":
                program.manual_review_reason = ""
            if program.contact_readiness in {"needs_contact_enrichment", "needs_manual_review", ""}:
                program.contact_readiness = derive_contact_readiness(program)

    return result


def programs_missing_official_path(programs: Iterable[FootballProgram]) -> list[FootballProgram]:
    return [
        p for p in programs
        if not (p.institution_url or p.athletics_url or p.football_program_url)
    ]
