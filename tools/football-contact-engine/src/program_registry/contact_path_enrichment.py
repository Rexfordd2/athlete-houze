"""Phase-1 official football recruiting-path enrichment (batch-controlled).

Discovers official questionnaire / staff-directory / football / camps paths.
Never invents coach names, personal emails, job titles, or social accounts.
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Iterable
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

from ..config import USER_AGENT
from ..types import utc_now_iso
from .athletics_host_discovery import (
    discover_athletics_host_from_institution_html,
    identity_evidence_for,
    is_rejected_discovery_host,
    looks_like_generic_athletics_homepage,
)
from .eligibility import is_outreach_ready
from .fetch import absolute_https_url
from .model import FootballProgram, SUPPORTED_CANONICAL_LEVELS, derive_contact_readiness

REJECT_HOST_FRAGMENTS = (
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
    "sportsengineplay.com",  # lost-and-found / third-party discovery
)

# Keep candidate lists short — Sidearm soft-404s are expensive.
# Prefer sport-code paths used by Sidearm/Presto (fball) before long football paths.
QUESTIONNAIRE_PATHS = (
    "/sports/fball/recruit",
    "/sports/football/recruit",
    "/sports/fball/recruits",
    "/sports/football/recruits",
    "/form/3",
    "/sb_output.aspx?form=3",
)

STAFF_PATHS = (
    "/sports/fball/coaches",
    "/sports/football/coaches",
    "/sports/fball/coaches/index",
    "/sports/football/roster/coaches",
    "/sports/fball/roster/coaches",
)

FOOTBALL_PATHS = (
    "/sports/fball",
    "/sports/fball/index",
    "/sports/football",
    "/sports/fb",
)

CAMPS_PATHS = (
    "/sports/fball/camps",
    "/sports/football/camps",
)

# Batch 002 prioritizes weak outreach tiers (NAIA/JUCO/CCCAA first).
BATCH_002_TIER_FLOORS = {
    "naia": 40,
    "juco": 30,
    "cccaa": 40,
    "college_fcs": 15,
    "college_d2": 10,
    "college_d3": 10,
    "college_fbs": 5,
}

# Batch 003: CCCAA / JUCO / NAIA hardest-path focus.
BATCH_003_TIER_FLOORS = {
    "cccaa": 35,
    "juco": 30,
    "naia": 35,
    "college_fcs": 20,
    "college_d2": 15,
    "college_d3": 10,
    "college_fbs": 5,
}

BATCH_003_TIER_ORDER = (
    "cccaa",
    "juco",
    "naia",
    "college_fcs",
    "college_d2",
    "college_d3",
    "college_fbs",
)

RECHECK_DAYS = {
    "verified_recruiting_questionnaire": 60,
    "verified_staff_directory": 30,
    "verified_recruiting_contact": 30,
    "verified_football_page": 60,
    "verified_athletics_page": 90,
    "camps_page": 30,
    "needs_contact_enrichment": 90,
    "needs_manual_review": 30,
}

BATCH_FIELDNAMES = [
    "program_id",
    "canonical_institution_name",
    "canonical_level",
    "conference",
    "state",
    "official_athletics_url",
    "official_football_url",
    "official_staff_directory_url",
    "official_questionnaire_url",
    "official_camps_url",
    "approved_public_recruiting_email",
    "approved_contact_role",
    "contact_readiness",
    "source_url",
    "source_authority",
    "verified_timestamp",
    "recheck_date",
    "manual_review_reason",
    "notes",
    "batch_priority_bucket",
    "draft_eligible",
]


@dataclass
class PathHit:
    url: str = ""
    kind: str = ""  # questionnaire|staff|football|camps|athletics|recruiting_email
    title: str = ""
    authority: str = "official_athletics_site"
    notes: str = ""


@dataclass
class RejectionRecord:
    program_id: str
    candidate_url: str
    rejection_reason: str
    requested_kind: str = ""
    final_url: str = ""
    checked_timestamp: str = ""


@dataclass
class EnrichmentRecord:
    program: FootballProgram
    priority_bucket: str = ""
    recruiting_email: str = ""
    contact_role: str = ""
    source_url: str = ""
    source_authority: str = ""
    verified_at: str = ""
    recheck_date: str = ""
    notes: str = ""
    hits: list[PathHit] = field(default_factory=list)
    rejections: list[RejectionRecord] = field(default_factory=list)
    athletics_host_discovered: str = ""
    athletics_host_source: str = ""
    platform_type: str = ""
    batch_001_processed: str = "false"
    selection_reason: str = ""
    discovery_priority: str = ""
    prior_contact_readiness: str = ""

    def to_batch_row(self) -> dict[str, str]:
        p = self.program
        readiness = p.contact_readiness or "needs_contact_enrichment"
        return {
            "program_id": p.program_id,
            "canonical_institution_name": p.canonical_institution_name,
            "canonical_level": p.canonical_level,
            "conference": p.conference,
            "state": p.state_province,
            "official_athletics_url": p.athletics_url,
            "official_football_url": p.football_program_url,
            "official_staff_directory_url": p.football_staff_url,
            "official_questionnaire_url": p.recruiting_questionnaire_url,
            "official_camps_url": p.camps_url,
            "approved_public_recruiting_email": self.recruiting_email,
            "approved_contact_role": self.contact_role,
            "contact_readiness": readiness,
            "source_url": self.source_url or p.primary_source_url,
            "source_authority": self.source_authority or p.source_authority,
            "verified_timestamp": self.verified_at or p.program_last_verified_at,
            "recheck_date": self.recheck_date,
            "manual_review_reason": p.manual_review_reason,
            "notes": self.notes or p.notes,
            "batch_priority_bucket": self.priority_bucket,
            "draft_eligible": "true" if is_outreach_ready(p) else "false",
        }


def _session() -> requests.Session:
    s = requests.Session()
    s.headers.update({"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,*/*"})
    return s


def _host(url: str) -> str:
    return urlparse(url).netloc.lower().split(":")[0]


def _registrable_hint(host: str) -> str:
    parts = [p for p in host.split(".") if p]
    if len(parts) >= 2:
        return ".".join(parts[-2:])
    return host


def same_official_family(candidate: str, base: str) -> bool:
    """Allow same athletics host family; reject obvious third parties.

    Official athletics platforms (Prestosports / Sidearm brand domains) are accepted
    when used as the athletics base itself. Cross-linking from a bare institution
    .edu to a third-party commercial recruiting site remains rejected.
    """
    if not candidate or not base:
        return False
    ch = _host(candidate)
    bh = _host(base)
    if not ch or not bh:
        return False
    if any(bad in ch for bad in REJECT_HOST_FRAGMENTS):
        return False
    if is_rejected_discovery_host(candidate) and "prestosports" not in ch and "hometownticketing" not in ch:
        # Allow official athletics platform hosts even if they appear in broader reject lists.
        if not any(tok in ch for tok in ("prestosports", "sidearm", "hometownticketing")):
            return False
    if ch == bh or ch.endswith("." + bh) or bh.endswith("." + ch):
        return True
    if _registrable_hint(ch) == _registrable_hint(bh):
        return True
    return False


def is_soft_404(final_url: str, html: str = "", status_code: int = 200) -> bool:
    if status_code >= 400:
        return True
    # Empty / bot-challenge bodies are not usable verification evidence.
    if status_code in {202, 204} and len(html or "") < 200:
        return True
    if len(html or "") < 20:
        return True
    low = (final_url or "").lower()
    if "/404" in low or "404-1.aspx" in low or "not-found" in low or "pagenotfound" in low:
        return True
    title = _page_title(html).lower()
    if any(
        tok in title
        for tok in (
            "page not found",
            "404 not found",
            "404 error",
            "404",
            "not found",
            "@title",
            "new home",
            "page has moved",
            "help is here",
            "this page could not be found",
            "page does not exist",
        )
    ):
        # Allow legitimate recruiting titles that mention help/found only as secondary words
        # when football recruiting signals dominate — still reject pure error titles.
        if "football" not in title and "recruit" not in title and "prospect" not in title:
            return True
        if any(
            tok in title
            for tok in ("404", "not found", "new home", "page has moved", "@title", "could not be found")
        ):
            return True
    head = (html or "")[:5000].lower()
    if "page not found" in head and "football" not in head[:800]:
        return True
    if "404 error" in head and "football" not in title:
        return True
    return False


def is_root_redirect(requested_url: str, final_url: str) -> bool:
    """True when a deep athletics path collapsed to site root / landing."""
    if not requested_url or not final_url:
        return False
    req = urlparse(requested_url)
    fin = urlparse(final_url)
    if _host(requested_url) and _host(final_url) and _registrable_hint(_host(requested_url)) != _registrable_hint(
        _host(final_url)
    ):
        return False
    req_path = (req.path or "/").rstrip("/") or "/"
    fin_path = (fin.path or "/").rstrip("/") or "/"
    if req_path in {"/", "/index", "/landing/index"}:
        return False
    deep = req_path.count("/") >= 2 or any(
        tok in req_path for tok in ("coach", "recruit", "football", "fball", "staff", "form")
    )
    if not deep:
        return False
    return fin_path in {"/", "/index", "/index.aspx", "/landing", "/landing/index", "/home"}


def is_generic_athletics_fallback(
    requested_url: str,
    final_url: str,
    html: str = "",
    title: str = "",
    *,
    expected_kind: str = "",
) -> bool:
    """Reject sport/staff/questionnaire probes that land on a generic athletics home."""
    if looks_like_generic_athletics_homepage(final_url, html, title):
        req = (requested_url or "").lower()
        if any(tok in req for tok in ("coach", "recruit", "questionnaire", "staff", "football", "fball")):
            return True
    title_l = (title or _page_title(html)).lower()
    # Sidearm sometimes returns sport-less "General" pages for wrong codes.
    if expected_kind in {"staff", "questionnaire", "football"} and title_l.startswith("general"):
        if "football" not in title_l:
            return True
    text = (html or "")[:10000].lower()
    if expected_kind == "staff":
        if looks_like_generic_athletics_homepage(final_url, html, title):
            return True
        if "football" not in f"{title_l} {final_url.lower()}" and "football" not in text:
            return True
    return False


def _page_title(html: str) -> str:
    if not html:
        return ""
    m = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    if not m:
        return ""
    return re.sub(r"\s+", " ", m.group(1)).strip()


def is_empty_or_challenge_body(html: str = "", status_code: int = 200, title: str = "") -> str:
    """Return rejection token for empty/challenge bodies, else empty string."""
    body = html or ""
    title_l = (title or _page_title(body)).lower()
    if status_code in {202, 204} and len(body) < 200:
        return "empty_body_or_challenge"
    if len(body) < 20:
        return "empty_body"
    challenge_tokens = (
        "captcha",
        "cf-browser-verification",
        "attention required",
        "enable javascript",
        "checking your browser",
        "access denied",
        "bot detection",
    )
    head = body[:4000].lower()
    if any(tok in head or tok in title_l for tok in challenge_tokens) and "football" not in title_l:
        return "challenge_page"
    return ""


def fetch_html(
    session: requests.Session,
    url: str,
    *,
    timeout: int = 8,
    delay: float = 0.15,
    max_chars: int = 120_000,
    retries: int = 1,
    sidearm_mode: bool = False,
) -> tuple[bool, str, str, int]:
    """Return (ok, final_url, html, status). Caps body size for Sidearm pages.

    Sidearm mode: one normal request + one delayed retry on empty/challenge body.
    Never treats empty content as a verified destination.
    """
    raw = absolute_https_url(url)
    if not raw:
        return False, "", "", 0
    if any(bad in _host(raw) for bad in REJECT_HOST_FRAGMENTS) or is_rejected_discovery_host(raw):
        return False, "", "", 0
    last_final = raw
    last_html = ""
    last_status = 0
    attempts = max(1, retries + 1)
    if sidearm_mode:
        attempts = max(attempts, 2)
    for attempt in range(attempts):
        wait = delay if attempt == 0 else (max(delay, 0.5) * (2 if sidearm_mode else 2))
        if wait:
            time.sleep(wait)
        try:
            resp = session.get(raw, timeout=timeout, allow_redirects=True, stream=True)
            final = absolute_https_url(str(resp.url)) or str(resp.url)
            chunks: list[str] = []
            size = 0
            try:
                for chunk in resp.iter_content(chunk_size=8192, decode_unicode=True):
                    if not chunk:
                        continue
                    if isinstance(chunk, bytes):
                        chunk = chunk.decode(resp.encoding or "utf-8", errors="replace")
                    chunks.append(chunk)
                    size += len(chunk)
                    if size >= max_chars:
                        break
            finally:
                resp.close()
            html = "".join(chunks)
            last_final, last_html, last_status = final, html, resp.status_code
            empty_reason = is_empty_or_challenge_body(html, resp.status_code)
            if empty_reason:
                # Bounded recheck only — do not verify empty content.
                continue
            if is_soft_404(final, html, resp.status_code):
                return False, final, html, resp.status_code
            if is_root_redirect(raw, final):
                return False, final, html, resp.status_code
            if resp.status_code < 400:
                return True, final, html, resp.status_code
            if resp.status_code in {401, 403, 429} and (
                _host(final).endswith(".edu") or _host(final).endswith(".org")
            ):
                return True, final, html, resp.status_code
            return False, final, html, resp.status_code
        except requests.RequestException:
            continue
    # Persistent empty/challenge after bounded retry.
    return False, last_final, last_html, last_status


def classify_questionnaire_page(title: str, html: str, url: str) -> tuple[bool, str]:
    """Accept only official football / athletics recruiting questionnaires."""
    if is_malformed_path_join(url):
        return False, "rejected_malformed_path_join"
    blob = f"{title} {url} {_page_title(html)}".lower()
    text = (html or "")[:20000].lower()
    if is_soft_404(url, html, 200):
        return False, "rejected_soft_404_or_dead_page"
    if looks_like_generic_athletics_homepage(url, html, title):
        return False, "rejected_generic_athletics_homepage"
    if any(bad in blob for bad in ("publicity", "media request", "credential", "ticket", "donor", "fan club")):
        return False, "rejected_publicity_or_media_form"
    if any(bad in blob for bad in ("camp registration", "youth camp", "showcase registration", "esports")):
        return False, "rejected_camp_or_event_registration"
    if "admission" in blob and "athlete" not in blob and "recruit" not in blob:
        return False, "rejected_generic_admissions_form"
    if any(bad in blob for bad in ("not found", "404", "new home", "help is here", "@title", "expired", "closed")):
        return False, "rejected_dead_or_placeholder_page"
    if "@title" in blob or blob.strip() in {"", "404"}:
        return False, "rejected_broken_form"
    # Reject soft-200 parent pages: URL claims recruit but title is only athletics home / news.
    title_l = (title or "").lower()
    if "/recruit" in (url or "").lower() or "questionnaire" in (url or "").lower():
        if not any(
            k in title_l or k in text[:3000]
            for k in ("questionnaire", "prospective", "recruit", "prospect")
        ):
            return False, "rejected_recruit_path_without_recruiting_content"
        if title_l and not any(
            k in title_l for k in ("recruit", "prospect", "questionnaire", "athlete form", "interest")
        ):
            # Title is athletics/news only while path says recruit — common soft-200.
            if any(k in title_l for k in ("athletics", "news", "home", "online campus")) and "football" not in title_l:
                return False, "rejected_soft200_parent_page"
    footballish = (
        "football" in text
        or "football" in blob
        or "/football" in (url or "").lower()
        or "/fball" in (url or "").lower()
        or "m-footbl" in (url or "").lower()
    )
    recruitingish = any(
        k in blob or k in text
        for k in (
            "prospective athlete",
            "prospective information",
            "prospect",
            "recruit",
            "questionnaire",
            "recruiting form",
            "athlete form",
            "interest form",
        )
    )
    # Require an actual form control or Sidearm form shell for questionnaire claims.
    has_form = ("<form" in text) or ("formengine" in text) or ("sidearmform" in text) or ("wufoo" in text)
    if footballish and recruitingish and has_form and (
        "questionnaire" in blob
        or "prospective" in blob
        or "recruit" in title_l
        or "prospect" in title_l
        or "form" in title_l
    ):
        return True, "official_football_or_athletics_recruiting_questionnaire"
    if recruitingish and "athletics" in blob and "football" in text and has_form and (
        "questionnaire" in blob or "prospective" in blob
    ):
        return True, "official_athletics_prospective_athlete_form_with_football"
    return False, "rejected_not_football_recruiting_questionnaire"


def classify_staff_page(title: str, html: str, url: str) -> tuple[bool, str]:
    if is_malformed_path_join(url):
        return False, "rejected_malformed_path_join"
    if is_soft_404(url, html, 200):
        return False, "rejected_soft_404_or_dead_page"
    if looks_like_generic_athletics_homepage(url, html, title):
        return False, "rejected_athletics_homepage_not_staff_directory"
    blob = f"{title} {url}".lower()
    text = (html or "")[:20000].lower()
    if any(tok in blob for tok in ("not found", "404", "new home", "help is here", "@title")):
        return False, "rejected_dead_or_placeholder_page"
    if any(tok in blob for tok in ("archive", "historical roster", "former coach")) and "current" not in blob:
        # Archived season pages without current-staff evidence.
        if "coach" not in text[:3000]:
            return False, "rejected_archived_or_historical_page"
    if "football" not in blob and "football" not in text and "/football" not in (url or "").lower() and "/fball" not in (
        url or ""
    ).lower():
        return False, "rejected_not_football_staff"
    # Require coach/staff evidence in title or visible body — not only the URL path.
    title_l = (title or "").lower()
    football_staff_visible = (
        ("head football coach" in text)
        or ("football coach" in text)
        or ("coaching staff" in text and "football" in text)
        or (title_l and "football" in title_l and any(k in title_l for k in ("coach", "staff", "directory")))
    )
    if football_staff_visible:
        return True, "official_football_staff_directory"
    if any(k in title_l for k in ("coach", "staff", "directory")) and "football" in f"{title_l} {text[:4000]}":
        # Title claims coaches and body mentions football coaching roles.
        if "coach" in text:
            return True, "official_football_staff_directory"
    if ("coach" in text or "coaching staff" in text) and "football" in text:
        return True, "official_football_staff_directory"
    return False, "rejected_weak_staff_signals"


_ROLE_RECRUITING_LOCAL = re.compile(
    r"^(football[-_.]?)?recruit(ing)?([-_.]football)?$",
    re.I,
)


def extract_role_based_recruiting_email(html: str) -> tuple[str, str]:
    """Only role-based public recruiting inboxes — never personal coach emails."""
    found: list[str] = []
    found.extend(
        re.findall(
            r"mailto:([A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,})",
            html or "",
            flags=re.I,
        )
    )
    found.extend(
        re.findall(
            r"\b([A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,})\b",
            html or "",
            flags=re.I,
        )
    )
    for email in found:
        local = email.split("@", 1)[0].lower()
        # Reject personal-looking locals (first.last / coach name patterns).
        if "coach" in local:
            continue
        if _ROLE_RECRUITING_LOCAL.match(local) or local in {
            "recruiting",
            "recruit",
            "football",
            "fbrecruiting",
            "fb.recruiting",
            "football.recruiting",
        }:
            return email.lower(), "published_recruiting_inbox"
    return "", ""


def extract_path_links(base_url: str, html: str) -> list[PathHit]:
    if not html:
        return []
    soup = BeautifulSoup(html, "lxml")
    hits: list[PathHit] = []
    for a in soup.find_all("a", href=True):
        href = (a.get("href") or "").strip()
        text = a.get_text(" ", strip=True)
        if not href or href.startswith("#") or href.lower().startswith("javascript:"):
            continue
        abs_url = absolute_https_url(urljoin(base_url, href))
        if not abs_url or not same_official_family(abs_url, base_url):
            continue
        blob = f"{href} {text}".lower()
        kind = ""
        if any(k in blob for k in ("questionnaire", "prospective", "recruit form", "/recruit", "recruits")):
            if "publicity" not in blob and "camp" not in blob:
                kind = "questionnaire"
        elif any(k in blob for k in ("coach", "staff directory", "/staff", "coaching staff")):
            kind = "staff"
        elif any(k in blob for k in ("camp", "prospect day", "showcase")):
            kind = "camps"
        elif re.search(r"/sports/(football|mfb|m-footbl)/?$", abs_url.lower()) or text.lower() == "football":
            kind = "football"
        if kind:
            hits.append(PathHit(url=abs_url, kind=kind, title=text[:120], notes="link_discovery"))
    return hits


def athletics_probe_base(url: str) -> str:
    """Normalize an athletics URL into a directory base safe for path joining.

    Prevents `.../index.html` + `sports/fball` from becoming
    `.../index.html/sports/fball` (common Soft-200 false-positive pattern).
    """
    raw = absolute_https_url(url)
    if not raw:
        return ""
    parsed = urlparse(raw)
    path = parsed.path or "/"
    # Collapse already-malformed file/path joins.
    path = re.sub(r"/[^/]+\.(html?|php|aspx?)(?=/|$)", "/", path, flags=re.I)
    path = re.sub(r"/{2,}", "/", path)
    if re.search(r"\.[a-zA-Z0-9]{2,5}$", path):
        path = path.rsplit("/", 1)[0] or "/"
    if not path.endswith("/"):
        path += "/"
    return f"{parsed.scheme}://{parsed.netloc}{path}"


def is_malformed_path_join(url: str) -> bool:
    low = (url or "").lower()
    if re.search(r"\.(html?|php|aspx?)/[a-z0-9]", low):
        return True
    if "/news-room/" in low and "/sports/" in low:
        return True
    if "/default.aspx/sports/" in low:
        return True
    return False


def athletics_base_for(program: FootballProgram) -> str:
    return athletics_probe_base(
        program.athletics_url or program.football_program_url or program.institution_url
    )


def priority_bucket_for(
    program: FootballProgram,
    *,
    best_ids: set[str],
    batch: str = "003",
) -> str:
    if program.program_id in best_ids:
        return "1_best_target"
    state = (program.state_province or "").upper()
    if state == "CA":
        return "2_california"
    if state == "TX":
        return "3_texas"
    level = program.canonical_level
    if batch == "003":
        # Batch 003 prefers hardest remaining contact tiers after CA/TX.
        if level == "cccaa":
            return "4_cccaa"
        if level == "juco":
            return "5_juco"
        if level == "naia":
            return "6_naia"
        if level == "college_fcs":
            return "7_fcs"
        if level == "college_d2":
            return "8_division_ii"
        if level == "college_d3":
            return "9_division_iii"
        if level == "college_fbs":
            return "10_fbs"
        return "11_other"
    # Legacy Batch 002 ordering.
    if level == "naia":
        return "4_naia"
    if level == "juco":
        return "5_juco"
    if level == "cccaa":
        return "6_cccaa"
    if level == "college_fcs":
        return "7_fcs"
    if level == "college_d2":
        return "8_division_ii"
    if level == "college_d3":
        return "9_division_iii"
    if level == "college_fbs":
        return "10_fbs"
    return "11_other"


def select_enrichment_batch(
    programs: list[FootballProgram],
    *,
    best_ids: Iterable[str] | None = None,
    limit: int = 150,
    already_ready: bool = False,
    tier_floors: dict[str, int] | None = None,
    previously_processed_ids: Iterable[str] | None = None,
    prefer_unprocessed: bool = True,
    batch: str = "003",
    tier_order: tuple[str, ...] | None = None,
) -> list[tuple[FootballProgram, str]]:
    """Select up to `limit` programs needing path enrichment, with all-tier coverage.

    Batch 003 default floors: CCCAA 35, JUCO 30, NAIA 35, FCS 20, D2 15, D3 10, FBS 5.
    Prefer Best → California → Texas → weak tiers. Prefer programs not already
    processed in a prior batch when prefer_unprocessed is True, but allow
    reprocessing non-ready prior-batch programs when a tier would otherwise undershoot.
    """
    best = set(best_ids or [])
    prior = set(previously_processed_ids or [])
    floors = tier_floors or (dict(BATCH_003_TIER_FLOORS) if batch == "003" else dict(BATCH_002_TIER_FLOORS))
    order = tier_order or (BATCH_003_TIER_ORDER if batch == "003" else (
        "naia", "juco", "cccaa", "college_fcs", "college_d2", "college_d3", "college_fbs"
    ))
    candidates: list[FootballProgram] = []
    for p in programs:
        if p.program_status != "active":
            continue
        if not already_ready and is_outreach_ready(p):
            continue
        if p.contact_readiness in {
            "verified_recruiting_contact",
            "verified_recruiting_questionnaire",
            "verified_staff_directory",
        } and not already_ready:
            continue
        candidates.append(p)

    def sort_key(p: FootballProgram) -> tuple:
        bucket = priority_bucket_for(p, best_ids=best, batch=batch)
        rank = int(bucket.split("_", 1)[0])
        state = (p.state_province or "").upper()
        state_rank = 0 if state == "CA" else 1 if state == "TX" else 2
        processed_rank = 1 if (prefer_unprocessed and p.program_id in prior) else 0
        host = _host(p.athletics_url or "")
        host_rank = 0 if host and not host.endswith(".edu") else 1
        has_fb = 0 if p.football_program_url else 1
        return (rank, processed_rank, state_rank, host_rank, has_fb, p.program_id)

    scored = sorted(candidates, key=sort_key)
    selected: list[tuple[FootballProgram, str]] = []
    selected_ids: set[str] = set()

    def _add(p: FootballProgram) -> None:
        if p.program_id in selected_ids or len(selected) >= limit:
            return
        selected.append((p, priority_bucket_for(p, best_ids=best, batch=batch)))
        selected_ids.add(p.program_id)

    for p in scored:
        if p.program_id in best:
            _add(p)

    by_level: dict[str, list[FootballProgram]] = {lvl: [] for lvl in SUPPORTED_CANONICAL_LEVELS}
    for p in scored:
        by_level.setdefault(p.canonical_level, []).append(p)

    for level in order:
        need = max(0, int(floors.get(level, 0)))
        if need <= 0:
            continue
        have = sum(1 for p, _ in selected if p.canonical_level == level)
        pool = by_level.get(level, [])
        for p in pool:
            if have >= need or len(selected) >= limit:
                break
            if p.program_id in selected_ids:
                continue
            if prefer_unprocessed and p.program_id in prior:
                continue
            _add(p)
            have += 1
        if have < need:
            for p in pool:
                if have >= need or len(selected) >= limit:
                    break
                if p.program_id in selected_ids:
                    continue
                _add(p)
                have += 1

    for p in scored:
        if len(selected) >= limit:
            break
        _add(p)

    return selected[:limit]


def recheck_date_for(readiness: str, verified_at: str | None = None) -> str:
    days = RECHECK_DAYS.get(readiness, 60)
    if verified_at:
        try:
            base = datetime.fromisoformat(verified_at.replace("Z", "+00:00"))
        except ValueError:
            base = datetime.now(timezone.utc)
    else:
        base = datetime.now(timezone.utc)
    return (base + timedelta(days=days)).date().isoformat()


def assign_readiness(program: FootballProgram, *, has_recruiting_email: bool = False) -> str:
    if has_recruiting_email:
        program.contact_readiness = "verified_recruiting_contact"
        return program.contact_readiness
    # Prefer questionnaire over staff when both exist (actionable athlete path).
    if program.recruiting_questionnaire_url:
        program.contact_readiness = "verified_recruiting_questionnaire"
    elif program.football_staff_url:
        program.contact_readiness = "verified_staff_directory"
    elif program.football_program_url:
        program.contact_readiness = "verified_football_page"
    elif program.athletics_url:
        program.contact_readiness = "verified_athletics_page"
    elif program.manual_review_reason:
        program.contact_readiness = "needs_manual_review"
    else:
        program.contact_readiness = derive_contact_readiness(program)
    return program.contact_readiness


def _record_rejection(
    record: EnrichmentRecord,
    *,
    candidate_url: str,
    reason: str,
    kind: str,
    final_url: str = "",
) -> None:
    record.rejections.append(
        RejectionRecord(
            program_id=record.program.program_id,
            candidate_url=candidate_url,
            rejection_reason=reason,
            requested_kind=kind,
            final_url=final_url,
            checked_timestamp=record.verified_at or utc_now_iso(),
        )
    )


def _validate_candidate_page(
    record: EnrichmentRecord,
    *,
    requested: str,
    ok: bool,
    final: str,
    html: str,
    kind: str,
    base: str,
    institution_name: str = "",
) -> tuple[bool, str]:
    if not ok:
        if is_root_redirect(requested, final):
            _record_rejection(
                record, candidate_url=requested, reason="rejected_root_redirect", kind=kind, final_url=final
            )
            return False, "rejected_root_redirect"
        if is_soft_404(final, html, 200 if html else 404):
            _record_rejection(
                record, candidate_url=requested, reason="rejected_soft_404", kind=kind, final_url=final
            )
            return False, "rejected_soft_404"
        _record_rejection(
            record, candidate_url=requested, reason="rejected_fetch_failed", kind=kind, final_url=final
        )
        return False, "rejected_fetch_failed"
    if not same_official_family(final, base) and not same_official_family(final, record.athletics_host_discovered or base):
        # Allow newly discovered athletics host that differs from institution .edu
        if record.athletics_host_discovered and same_official_family(final, record.athletics_host_discovered):
            pass
        else:
            _record_rejection(
                record, candidate_url=requested, reason="rejected_off_family_host", kind=kind, final_url=final
            )
            return False, "rejected_off_family_host"
    title = _page_title(html)
    if is_generic_athletics_fallback(requested, final, html, title, expected_kind=kind):
        _record_rejection(
            record,
            candidate_url=requested,
            reason="rejected_generic_athletics_fallback",
            kind=kind,
            final_url=final,
        )
        return False, "rejected_generic_athletics_fallback"
    if institution_name and record.athletics_host_discovered:
        # Cross-check shared-platform identity when host differs from institution domain
        # or when Prestosports / shared athletics platforms are used.
        host_final = _host(final)
        shared_platform = any(
            tok in host_final for tok in ("prestosports", "sidearm", "hometownticketing")
        ) or _registrable_hint(host_final) != _registrable_hint(_host(base))
        if shared_platform:
            ok_id, evidence = identity_evidence_for(institution_name, html, final, title)
            if not ok_id:
                _record_rejection(
                    record,
                    candidate_url=requested,
                    reason=f"rejected_wrong_institution:{evidence}",
                    kind=kind,
                    final_url=final,
                )
                return False, "rejected_wrong_institution"
    # Empty/challenge bodies must never validate.
    empty_reason = is_empty_or_challenge_body(html, 200, title)
    if empty_reason:
        _record_rejection(
            record,
            candidate_url=requested,
            reason=f"rejected_{empty_reason}",
            kind=kind,
            final_url=final,
        )
        return False, f"rejected_{empty_reason}"
    return True, "ok"


def enrich_one_program(
    program: FootballProgram,
    *,
    session: requests.Session | None = None,
    delay: float = 0.15,
    priority_bucket: str = "",
) -> EnrichmentRecord:
    sess = session or _session()
    checked_at = utc_now_iso()
    record = EnrichmentRecord(
        program=program,
        priority_bucket=priority_bucket,
        verified_at=checked_at,
        prior_contact_readiness=program.contact_readiness or "",
    )
    notes: list[str] = []

    def _looks_sidearm(url: str) -> bool:
        low = (url or "").lower()
        return "/landing/index" in low or "sidearm" in low or "sports/fball" in low

    def _fetch(url: str, *, timeout: int = 8) -> tuple[bool, str, str, int]:
        sidearm = _looks_sidearm(url) or _looks_sidearm(program.athletics_url or "")
        return fetch_html(
            sess,
            url,
            delay=max(delay, 0.35) if sidearm else delay,
            timeout=timeout,
            retries=1,
            sidearm_mode=sidearm,
        )

    # Conference / governing-body evidence (authority signal; not a contact path).
    if program.official_directory_url or program.primary_source_url:
        notes.append(
            "conference_or_governing_body_evidence:"
            f"{program.official_directory_url or program.primary_source_url}"
        )
        if not record.source_authority:
            record.source_authority = "official_governing_body_or_conference_directory"

    # --- Phase: athletics-host-first discovery ---
    base = athletics_base_for(program)
    if not program.athletics_url and program.institution_url:
        ok_inst, final_inst, html_inst, _st = _fetch(program.institution_url, timeout=10)

        def _fetch_candidate(url: str):
            ok, final, html, status = _fetch(url, timeout=8)
            chain = f"{url}->{final}" if final else url
            return ok, final, html, status, chain

        if ok_inst and html_inst:
            discovery = discover_athletics_host_from_institution_html(
                institution_name=program.canonical_institution_name,
                institution_url=program.institution_url,
                html=html_inst,
                final_url=final_inst,
                fetch_candidate=_fetch_candidate,
            )
            if discovery.athletics_host_url:
                program.athletics_url = discovery.athletics_host_url
                record.athletics_host_discovered = discovery.athletics_host_url
                record.athletics_host_source = discovery.discovery_source
                record.platform_type = discovery.platform_type
                notes.append(
                    f"athletics_host_discovered:{discovery.platform_type}:{discovery.discovery_source}"
                )
                notes.append(f"identity:{discovery.institutional_identity_evidence}")
                base = discovery.athletics_host_url
            else:
                notes.append("athletics_host_discovery_missed")
                notes.extend(discovery.notes[:6])
        else:
            notes.append("institution_page_unreachable_for_host_discovery")

    # If athletics_url already present but looks like a wrong institution path
    # (e.g. athleticsgiving), try rediscovery when no football path exists.
    if (
        program.athletics_url
        and not program.football_program_url
        and not program.football_staff_url
        and program.institution_url
        and any(bad in (program.athletics_url or "").lower() for bad in ("giving", "intramural", "kinesiology"))
    ):
        ok_inst, final_inst, html_inst, _st = _fetch(program.institution_url, timeout=10)

        def _fetch_candidate2(url: str):
            ok, final, html, status = _fetch(url, timeout=8)
            return ok, final, html, status, f"{url}->{final}"

        if ok_inst and html_inst:
            discovery = discover_athletics_host_from_institution_html(
                institution_name=program.canonical_institution_name,
                institution_url=program.institution_url,
                html=html_inst,
                final_url=final_inst,
                fetch_candidate=_fetch_candidate2,
            )
            if discovery.athletics_host_url and discovery.athletics_host_url != program.athletics_url:
                notes.append(f"athletics_url_replaced:{program.athletics_url}")
                program.athletics_url = discovery.athletics_host_url
                record.athletics_host_discovered = discovery.athletics_host_url
                record.athletics_host_source = discovery.discovery_source
                record.platform_type = discovery.platform_type
                base = discovery.athletics_host_url

    base = athletics_base_for(program)
    if not base:
        program.manual_review_reason = program.manual_review_reason or "missing_institution_or_athletics_url"
        program.contact_readiness = "needs_manual_review"
        record.notes = "no_base_url"
        record.recheck_date = recheck_date_for(program.contact_readiness, checked_at)
        return record

    if not record.athletics_host_discovered and program.athletics_url:
        record.athletics_host_discovered = program.athletics_url
        record.athletics_host_source = record.athletics_host_source or "prior_registry_athletics_url"
        record.platform_type = record.platform_type or "unknown"

    # Without an athletics or known football host, avoid burning probes on bare .edu homepages.
    if not program.athletics_url and not program.football_program_url:
        host = _host(base)
        if host.endswith(".edu") and "athletics" not in host and "sports" not in host:
            assign_readiness(program)
            program.source_last_checked_at = checked_at
            program.program_last_verified_at = checked_at
            notes.append("skipped_exhaustive_probe_institution_only")
            record.source_url = program.institution_url
            record.source_authority = "official_institution_page"
            record.notes = f"contact_path_batch_003={';'.join(notes)}; checked={checked_at}"
            program.notes = f"{(program.notes or '').strip()}; {record.notes}".strip("; ")
            record.recheck_date = recheck_date_for(program.contact_readiness, checked_at)
            return record

    football_html = ""
    host_base = athletics_probe_base(program.athletics_url or base) or base
    # Persist normalized athletics URL when prior value was a file-path join hazard.
    if program.athletics_url and is_malformed_path_join(program.athletics_url):
        notes.append(f"athletics_url_malformed_cleared:{program.athletics_url}")
        program.athletics_url = host_base.rstrip("/")
        record.athletics_host_discovered = program.athletics_url
    elif program.athletics_url and athletics_probe_base(program.athletics_url) != absolute_https_url(
        program.athletics_url if program.athletics_url.endswith("/") else program.athletics_url + "/"
    ):
        normalized = athletics_probe_base(program.athletics_url).rstrip("/")
        if normalized and normalized != program.athletics_url.rstrip("/"):
            # Only rewrite when the old URL ended with a document filename.
            if re.search(r"\.(html?|php|aspx?)$", program.athletics_url, re.I):
                notes.append(f"athletics_url_normalized:{program.athletics_url}->{normalized}")
                program.athletics_url = normalized
                host_base = athletics_probe_base(normalized) or host_base

    # Priority 1: questionnaire
    if not program.recruiting_questionnaire_url:
        for path in QUESTIONNAIRE_PATHS:
            cand = absolute_https_url(urljoin(host_base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = _fetch(cand)
            valid, reason = _validate_candidate_page(
                record,
                requested=cand or "",
                ok=ok,
                final=final,
                html=html,
                kind="questionnaire",
                base=host_base,
                institution_name=program.canonical_institution_name,
            )
            if not valid:
                notes.append(f"questionnaire_rejected:{reason}")
                continue
            title = _page_title(html)
            good, q_reason = classify_questionnaire_page(title, html, final)
            if not good:
                _record_rejection(
                    record, candidate_url=cand or "", reason=q_reason, kind="questionnaire", final_url=final
                )
                notes.append(f"questionnaire_rejected:{q_reason}")
                continue
            program.recruiting_questionnaire_url = final
            record.hits.append(PathHit(url=final, kind="questionnaire", title=title, notes=q_reason))
            notes.append(f"questionnaire_verified:{q_reason}")
            email, role = extract_role_based_recruiting_email(html)
            if email:
                record.recruiting_email = email
                record.contact_role = role
            break

    # Priority 2: staff directory
    if not program.football_staff_url:
        for path in STAFF_PATHS:
            cand = absolute_https_url(urljoin(host_base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = _fetch(cand)
            valid, reason = _validate_candidate_page(
                record,
                requested=cand or "",
                ok=ok,
                final=final,
                html=html,
                kind="staff",
                base=host_base,
                institution_name=program.canonical_institution_name,
            )
            if not valid:
                notes.append(f"staff_rejected:{reason}")
                continue
            title = _page_title(html)
            good, s_reason = classify_staff_page(title, html, final)
            if not good:
                _record_rejection(
                    record, candidate_url=cand or "", reason=s_reason, kind="staff", final_url=final
                )
                notes.append(f"staff_rejected:{s_reason}")
                continue
            program.football_staff_url = final
            record.hits.append(PathHit(url=final, kind="staff", title=title, notes=s_reason))
            notes.append(f"staff_directory_verified:{s_reason}")
            email, role = extract_role_based_recruiting_email(html)
            if email and not record.recruiting_email:
                record.recruiting_email = email
                record.contact_role = role
                notes.append("published_recruiting_email_on_staff_page")
            for hit in extract_path_links(final, html):
                if hit.kind == "questionnaire" and not program.recruiting_questionnaire_url:
                    q_ok, q_final, q_html, _ = _fetch(hit.url)
                    q_valid, _q_rej = _validate_candidate_page(
                        record,
                        requested=hit.url,
                        ok=q_ok,
                        final=q_final,
                        html=q_html,
                        kind="questionnaire",
                        base=host_base,
                        institution_name=program.canonical_institution_name,
                    )
                    if q_valid:
                        q_title = _page_title(q_html)
                        q_good, q_reason = classify_questionnaire_page(q_title, q_html, q_final)
                        if q_good:
                            program.recruiting_questionnaire_url = q_final
                            notes.append(f"questionnaire_from_staff_link:{q_reason}")
            break

        # Sidearm/Presto all-sports staff directory with visible football coaches.
        if not program.football_staff_url:
            for path in ("/staff-directory", "/athletics/directory/index", "/Inside_Athletics/directory/coaches"):
                cand = absolute_https_url(urljoin(host_base.rstrip("/") + "/", path.lstrip("/")))
                ok, final, html, _ = _fetch(cand)
                if not ok:
                    continue
                title = _page_title(html)
                if looks_like_generic_athletics_homepage(final, html, title):
                    _record_rejection(
                        record,
                        candidate_url=cand or "",
                        reason="rejected_athletics_homepage_not_staff_directory",
                        kind="staff",
                        final_url=final,
                    )
                    continue
                good, s_reason = classify_staff_page(title, html, final)
                if good:
                    program.football_staff_url = final
                    notes.append(f"staff_directory_verified_allsports_filtered:{s_reason}")
                    record.hits.append(PathHit(url=final, kind="staff", title=title, notes=s_reason))
                    break

    # Priority 3: football program page (and link harvest for questionnaire/camps)
    if not program.football_program_url:
        for path in FOOTBALL_PATHS:
            cand = absolute_https_url(urljoin(host_base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = _fetch(cand)
            valid, reason = _validate_candidate_page(
                record,
                requested=cand or "",
                ok=ok,
                final=final,
                html=html,
                kind="football",
                base=host_base,
                institution_name=program.canonical_institution_name,
            )
            if not valid:
                notes.append(f"football_rejected:{reason}")
                continue
            title = _page_title(html)
            if "football" in f"{title} {final}".lower() or "football" in (html or "").lower()[:6000] or "/fball" in (
                final or ""
            ).lower():
                # Reject generic athletics homepage masquerading as football page.
                if looks_like_generic_athletics_homepage(final, html, title) and "football" not in title.lower():
                    _record_rejection(
                        record,
                        candidate_url=cand or "",
                        reason="rejected_generic_athletics_as_football",
                        kind="football",
                        final_url=final,
                    )
                    continue
                program.football_program_url = final
                football_html = html
                record.hits.append(PathHit(url=final, kind="football", title=title))
                notes.append("football_page_verified")
                break

    if program.football_program_url and not program.recruiting_questionnaire_url:
        if not football_html:
            ok_fb, _f, football_html, _ = _fetch(program.football_program_url)
            if not ok_fb:
                football_html = ""
        for hit in extract_path_links(program.football_program_url, football_html):
            if hit.kind == "questionnaire" and not program.recruiting_questionnaire_url:
                q_ok, q_final, q_html, _ = _fetch(hit.url)
                if not q_ok:
                    continue
                q_title = _page_title(q_html)
                q_good, q_reason = classify_questionnaire_page(q_title, q_html, q_final)
                if q_good:
                    program.recruiting_questionnaire_url = q_final
                    notes.append(f"questionnaire_from_football_link:{q_reason}")
            elif hit.kind == "camps" and not program.camps_url:
                program.camps_url = hit.url
                notes.append("camps_from_football_link")
            elif hit.kind == "staff" and not program.football_staff_url:
                s_ok, s_final, s_html, _ = _fetch(hit.url)
                if s_ok:
                    s_title = _page_title(s_html)
                    s_good, s_reason = classify_staff_page(s_title, s_html, s_final)
                    if s_good:
                        program.football_staff_url = s_final
                        notes.append(f"staff_from_football_link:{s_reason}")

    # Optional camps probe only when still missing and we already have an actionable path.
    if not program.camps_url and (program.recruiting_questionnaire_url or program.football_staff_url):
        for path in CAMPS_PATHS:
            cand = absolute_https_url(urljoin(host_base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = _fetch(cand, timeout=6)
            if not ok:
                continue
            title = _page_title(html)
            blob = f"{title} {final} {(html or '')[:3000]}".lower()
            if "camp" in blob and "football" in blob:
                program.camps_url = final
                notes.append("camps_page_verified")
                break

    if not (program.athletics_url or program.football_program_url or program.institution_url):
        program.manual_review_reason = "inaccessible_or_missing_official_path"
        program.contact_readiness = "needs_manual_review"
    else:
        if program.manual_review_reason in {
            "missing_institution_or_athletics_url",
            "inaccessible_or_missing_official_path",
        } and (program.athletics_url or program.football_program_url):
            program.manual_review_reason = ""
        assign_readiness(program, has_recruiting_email=bool(record.recruiting_email))

    program.source_last_checked_at = checked_at
    program.program_last_verified_at = checked_at
    if record.recruiting_email:
        record.source_url = (
            program.football_staff_url
            or program.recruiting_questionnaire_url
            or program.football_program_url
        )
        record.source_authority = "official_athletics_published_recruiting_email"
        record.contact_role = record.contact_role or "published_recruiting_inbox"
    elif program.recruiting_questionnaire_url:
        record.source_url = program.recruiting_questionnaire_url
        record.source_authority = "official_recruiting_questionnaire"
        record.contact_role = record.contact_role or "recruiting_questionnaire"
    elif program.football_staff_url:
        record.source_url = program.football_staff_url
        record.source_authority = "official_football_staff_directory"
        record.contact_role = record.contact_role or "football_staff_directory"
    elif program.football_program_url:
        record.source_url = program.football_program_url
        record.source_authority = "official_football_program_page"
        record.contact_role = ""
    elif program.athletics_url:
        record.source_url = program.athletics_url
        record.source_authority = "official_athletics_page"
    else:
        record.source_url = program.institution_url
        record.source_authority = "official_institution_page"

    enrich_note = f"contact_path_batch_003={';'.join(notes) or 'checked_no_actionable_path'}; checked={checked_at}"
    existing = (program.notes or "").strip()
    program.notes = f"{existing}; {enrich_note}".strip("; ")
    record.notes = enrich_note
    record.recheck_date = recheck_date_for(program.contact_readiness, checked_at)
    return record


def enrich_batch(
    selected: list[tuple[FootballProgram, str]],
    *,
    delay: float = 0.15,
    workers: int = 4,
) -> list[EnrichmentRecord]:
    from concurrent.futures import ThreadPoolExecutor, as_completed

    total = len(selected)
    out_by_id: dict[str, EnrichmentRecord] = {}

    def _work(item: tuple[FootballProgram, str]) -> EnrichmentRecord:
        program, bucket = item
        sess = _session()
        try:
            return enrich_one_program(program, session=sess, delay=delay, priority_bucket=bucket)
        except Exception as exc:  # noqa: BLE001
            program.manual_review_reason = f"enrichment_exception:{type(exc).__name__}"
            program.contact_readiness = "needs_manual_review"
            rec = EnrichmentRecord(
                program=program,
                priority_bucket=bucket,
                verified_at=utc_now_iso(),
                notes=f"exception:{exc}",
            )
            rec.recheck_date = recheck_date_for(program.contact_readiness, rec.verified_at)
            return rec

    completed = 0
    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        futures = {pool.submit(_work, item): item[0].program_id for item in selected}
        for fut in as_completed(futures):
            rec = fut.result()
            out_by_id[rec.program.program_id] = rec
            completed += 1
            if completed == 1 or completed % 10 == 0 or completed == total:
                ready = sum(1 for r in out_by_id.values() if is_outreach_ready(r.program))
                hosts = sum(1 for r in out_by_id.values() if r.athletics_host_discovered)
                print(
                    f"batch_003 progress {completed}/{total} ready_so_far={ready} hosts={hosts}",
                    flush=True,
                )

    # Preserve selection order for stable outputs.
    return [out_by_id[p.program_id] for p, _ in selected if p.program_id in out_by_id]
