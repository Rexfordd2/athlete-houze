"""Athletics-host-first discovery for football contact enrichment.

Discovers the official athletics domain before guessing page paths.
Never invents contacts. Commercial recruiting directories are rejected.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

from ..types import utc_now_iso
from .fetch import absolute_https_url
from .identity import normalize_institution_name

# Hosts / fragments that are never official athletics sites.
REJECT_DISCOVERY_HOST_FRAGMENTS = (
    "wikipedia.org",
    "fandom.com",
    "ncsa",
    "linkedin.com",
    "facebook.com",
    "instagram.com",
    "twitter.com",
    "x.com",
    "tiktok.com",
    "hudl.com",
    "maxpreps.com",
    "sportsengineplay.com",
    "youtube.com",
    "google.com",
    "bing.com",
    "yahoo.com",
    "bncollege.com",
    "bookstore",
    "instructure.com",
    "okta.com",
    "schooljobs.com",
    "boarddocs.com",
    "opencccapply",
    "adp.com",
    "workforcenow",
)

OFFICIAL_PLATFORM_HINTS = (
    "prestosports.com",
    "sidearmsports.com",
    "sidearm",
    "stretchinternet.com",
    "hometownticketing.com",
    "/landing/index",
    "sportngin.com",
)

ATHLETICS_LINK_TOKENS = (
    "athletics",
    "athletic",
    "sports",
    "football",
    "fball",
    "presto",
    "sidearm",
    "bulldogs",
    "wildcats",
    "roadrunners",
    "marauders",
    "beavers",
    "buccaneers",
    "hawks",
    "eagles",
    "firestorm",
    "go",
)

COMMERCIAL_RECRUITING_HINTS = (
    "ncsa",
    "captainu",
    "sportsrecruits",
    "prepstar",
    "247sports",
    "rivals.com",
    "espn.com",
)


@dataclass
class AthleticsHostDiscovery:
    athletics_host_url: str = ""
    discovery_source: str = ""
    redirect_chain: str = ""
    institutional_identity_evidence: str = ""
    source_authority: str = ""
    platform_type: str = ""  # institution_owned|prestosports|sidearm|other_official|unknown
    checked_timestamp: str = ""
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, str]:
        return {
            "athletics_host_url": self.athletics_host_url,
            "discovery_source": self.discovery_source,
            "redirect_chain": self.redirect_chain,
            "institutional_identity_evidence": self.institutional_identity_evidence,
            "source_authority": self.source_authority,
            "platform_type": self.platform_type,
            "checked_timestamp": self.checked_timestamp,
            "notes": ";".join(self.notes),
        }


def _host(url: str) -> str:
    return urlparse(url).netloc.lower().split(":")[0]


def _registrable_hint(host: str) -> str:
    parts = [p for p in (host or "").split(".") if p]
    if len(parts) >= 2:
        return ".".join(parts[-2:])
    return host


def classify_platform(url: str, html: str = "") -> str:
    low_url = (url or "").lower()
    low_html = (html or "")[:8000].lower()
    if "prestosports" in low_url or "prestosports" in low_html:
        return "prestosports"
    if (
        "sidearm" in low_html
        or "/landing/index" in low_url
        or "sidearmsports" in low_url
        or "sports/fball" in low_url
    ):
        # Sidearm commonly uses /landing/index and /sports/fball
        if "/landing/index" in low_url or "sidearm" in low_html or "sports/fball" in low_html:
            return "sidearm"
    if "stretchinternet" in low_url or "stretch internet" in low_html:
        return "other_official"
    if "hometownticketing" in low_url:
        return "other_official"
    host = _host(url)
    if host.endswith(".edu") or host.endswith(".org"):
        return "institution_owned"
    if host:
        return "other_official"
    return "unknown"


def is_rejected_discovery_host(url: str) -> bool:
    host = _host(url)
    blob = f"{host} {url}".lower()
    if any(bad in blob for bad in REJECT_DISCOVERY_HOST_FRAGMENTS):
        return True
    if any(bad in blob for bad in COMMERCIAL_RECRUITING_HINTS):
        return True
    return False


def institution_name_tokens(name: str) -> list[str]:
    norm = normalize_institution_name(name)
    stop = {
        "university",
        "college",
        "community",
        "state",
        "the",
        "of",
        "and",
        "at",
        "junior",
        "technical",
        "institute",
        "school",
    }
    tokens = [t for t in norm.split() if len(t) >= 3 and t not in stop]
    return tokens


def identity_evidence_for(name: str, html: str, url: str, title: str = "") -> tuple[bool, str]:
    """Require institutional identity on a candidate athletics host."""
    tokens = institution_name_tokens(name)
    blob = f"{title} {url} {(html or '')[:12000]}".lower()
    if not tokens:
        # Fall back to raw normalized name substring.
        norm = normalize_institution_name(name)
        if norm and norm in normalize_institution_name(blob):
            return True, f"name_match:{norm}"
        return False, "no_identity_tokens"
    hits = [t for t in tokens if t in blob]
    # Also accept strong nickname/brand domains when athletics keywords present.
    athleticsish = any(k in blob for k in ("athletics", "athletic", "sports", "football", "fball"))
    if len(hits) >= 1 and athleticsish:
        return True, f"token_match:{','.join(hits[:4])}"
    if len(hits) >= 2:
        return True, f"multi_token_match:{','.join(hits[:4])}"
    # Shared platform wrong-institution: reject when no tokens and another college named.
    other_college = bool(re.search(r"\b(university|college)\b", blob)) and not hits
    if other_college and not athleticsish:
        return False, "wrong_institution_signals"
    if athleticsish and hits:
        return True, f"token_match:{','.join(hits[:4])}"
    return False, f"identity_weak:hits={','.join(hits) or 'none'}"


def _page_title(html: str) -> str:
    if not html:
        return ""
    m = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    if not m:
        return ""
    return re.sub(r"\s+", " ", m.group(1)).strip()


def extract_athletics_candidate_links(base_url: str, html: str) -> list[tuple[str, str]]:
    """Return (abs_url, anchor_text) athletics-ish links from an institution page."""
    if not html or not base_url:
        return []
    soup = BeautifulSoup(html, "lxml")
    out: list[tuple[str, str]] = []
    seen: set[str] = set()
    for a in soup.find_all("a", href=True):
        href = (a.get("href") or "").strip()
        text = a.get_text(" ", strip=True)
        if not href or href.startswith("#") or href.lower().startswith("javascript:"):
            continue
        abs_url = absolute_https_url(urljoin(base_url, href))
        if not abs_url or abs_url in seen:
            continue
        if is_rejected_discovery_host(abs_url):
            continue
        blob = f"{href} {text} {abs_url}".lower()
        if any(tok in blob for tok in ATHLETICS_LINK_TOKENS):
            # Prefer external athletics brands / athletics paths over random transport links.
            if "transport" in blob and "athlet" not in blob and "sport" not in blob:
                continue
            seen.add(abs_url)
            out.append((abs_url, text[:120]))
    return out


def score_athletics_candidate(url: str, text: str, institution_url: str) -> int:
    host = _host(url)
    inst_host = _host(institution_url)
    score = 0
    blob = f"{url} {text}".lower()
    if any(k in blob for k in ("athletics", "athletic")):
        score += 5
    if any(k in blob for k in ("football", "fball")):
        score += 3
    if any(k in blob for k in ("sports", "presto", "sidearm")):
        score += 2
    if "/landing/index" in blob:
        score += 4
    if host and inst_host and _registrable_hint(host) != _registrable_hint(inst_host):
        # External official athletics domains are often the true host.
        score += 3
    if host.endswith(".edu") and "athletics" in host:
        score += 4
    if "intramural" in blob:
        score -= 5
    if "giving" in blob and "athlet" in blob:
        score -= 2
    return score


def discover_athletics_host_from_institution_html(
    *,
    institution_name: str,
    institution_url: str,
    html: str,
    final_url: str,
    fetch_candidate,
) -> AthleticsHostDiscovery:
    """Discover athletics host from an already-fetched institution page.

    `fetch_candidate(url) -> (ok, final_url, html, status, redirect_chain)`
    """
    checked = utc_now_iso()
    result = AthleticsHostDiscovery(checked_timestamp=checked)
    if not institution_url or not html:
        result.notes.append("missing_institution_html")
        return result

    candidates = extract_athletics_candidate_links(final_url or institution_url, html)
    ranked = sorted(
        candidates,
        key=lambda item: score_athletics_candidate(item[0], item[1], institution_url),
        reverse=True,
    )
    for cand_url, anchor in ranked[:12]:
        ok, final, cand_html, status, chain = fetch_candidate(cand_url)
        if not ok or not final:
            result.notes.append(f"candidate_fetch_failed:{cand_url}")
            continue
        if is_rejected_discovery_host(final):
            result.notes.append(f"rejected_host:{final}")
            continue
        title = _page_title(cand_html)
        identity_ok, evidence = identity_evidence_for(institution_name, cand_html, final, title)
        blob = f"{title} {final} {(cand_html or '')[:8000]}".lower()
        athleticsish = any(k in blob for k in ("athletics", "athletic", "sports", "football", "fball"))
        if not athleticsish:
            result.notes.append(f"not_athletics:{final}")
            continue
        if not identity_ok and _registrable_hint(_host(final)) != _registrable_hint(_host(institution_url)):
            # Cross-domain hosts must prove institutional identity.
            result.notes.append(f"identity_failed:{final}:{evidence}")
            continue
        # Accept same-institution athletics path even with weaker identity (same host family).
        result.athletics_host_url = final
        result.discovery_source = "official_institution_website_athletics_navigation"
        result.redirect_chain = chain or f"{cand_url}->{final}"
        result.institutional_identity_evidence = evidence or f"anchor:{anchor}"
        result.source_authority = "official_institution_athletics_link"
        result.platform_type = classify_platform(final, cand_html)
        result.notes.append(f"accepted_from_nav:{anchor[:80]}")
        return result

    # Fallback: same-host /athletics or /sports only when content looks athletic.
    for path in ("/athletics", "/sports"):
        cand = absolute_https_url(urljoin((final_url or institution_url).rstrip("/") + "/", path.lstrip("/")))
        if not cand:
            continue
        ok, final, cand_html, status, chain = fetch_candidate(cand)
        if not ok or not final:
            continue
        title = _page_title(cand_html)
        blob = f"{title} {final} {(cand_html or '')[:6000]}".lower()
        if any(k in blob for k in ("athletics", "athletic", "sports", "football")):
            # Reject soft paths that are clearly not athletics (e.g. academic kinesiology).
            if "kinesiology" in blob and "football" not in blob and "varsity" not in blob:
                continue
            identity_ok, evidence = identity_evidence_for(institution_name, cand_html, final, title)
            result.athletics_host_url = final
            result.discovery_source = "official_institution_athletics_path_probe"
            result.redirect_chain = chain or f"{cand}->{final}"
            result.institutional_identity_evidence = evidence
            result.source_authority = "official_institution_athletics_path"
            result.platform_type = classify_platform(final, cand_html)
            result.notes.append(f"accepted_path_probe:{path}")
            return result

    result.notes.append("no_athletics_host_discovered")
    return result


def looks_like_generic_athletics_homepage(url: str, html: str = "", title: str = "") -> bool:
    """True when destination is an athletics root / landing, not a sport-specific page."""
    path = (urlparse(url).path or "/").lower().rstrip("/") or "/"
    low_title = (title or _page_title(html)).lower()
    if path in {"/", "/index", "/index.aspx", "/landing", "/landing/index", "/home"}:
        if any(k in low_title for k in ("athletics", "official athletics", "home of")):
            return True
        if "football" not in low_title and "coach" not in low_title:
            return True
    if path.endswith("/landing/index"):
        return True
    return False
