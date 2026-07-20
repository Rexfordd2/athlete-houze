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
QUESTIONNAIRE_PATHS = (
    "/form/3",
    "/sb_output.aspx?form=3",
    "/sports/football/recruit",
    "/sports/football/recruits",
)

STAFF_PATHS = (
    "/sports/football/coaches",
    "/sports/football/roster/coaches",
)

FOOTBALL_PATHS = (
    "/sports/football",
)

CAMPS_PATHS = (
    "/sports/football/camps",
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
    """Allow same athletics host family; reject obvious third parties."""
    if not candidate or not base:
        return False
    ch = _host(candidate)
    bh = _host(base)
    if not ch or not bh:
        return False
    if any(bad in ch for bad in REJECT_HOST_FRAGMENTS):
        return False
    if ch == bh or ch.endswith("." + bh) or bh.endswith("." + ch):
        return True
    return _registrable_hint(ch) == _registrable_hint(bh)


def is_soft_404(final_url: str, html: str = "", status_code: int = 200) -> bool:
    if status_code >= 400:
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
            "404",
            "not found",
            "@title",
            "new home",
            "page has moved",
            "help is here",
        )
    ):
        # Allow legitimate recruiting titles that mention help/found only as secondary words
        # when football recruiting signals dominate — still reject pure error titles.
        if "football" not in title and "recruit" not in title and "prospect" not in title:
            return True
        if any(tok in title for tok in ("404", "not found", "new home", "page has moved", "@title")):
            return True
    head = (html or "")[:5000].lower()
    if "page not found" in head and "football" not in head[:800]:
        return True
    return False


def _page_title(html: str) -> str:
    if not html:
        return ""
    m = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    if not m:
        return ""
    return re.sub(r"\s+", " ", m.group(1)).strip()


def fetch_html(
    session: requests.Session,
    url: str,
    *,
    timeout: int = 8,
    delay: float = 0.02,
    max_chars: int = 120_000,
) -> tuple[bool, str, str, int]:
    """Return (ok, final_url, html, status). Caps body size for Sidearm pages."""
    raw = absolute_https_url(url)
    if not raw:
        return False, "", "", 0
    if any(bad in _host(raw) for bad in REJECT_HOST_FRAGMENTS):
        return False, "", "", 0
    if delay:
        time.sleep(delay)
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
        if is_soft_404(final, html, resp.status_code):
            return False, final, html, resp.status_code
        if resp.status_code < 400:
            return True, final, html, resp.status_code
        if resp.status_code in {401, 403, 429} and (
            _host(final).endswith(".edu") or _host(final).endswith(".org")
        ):
            return True, final, html, resp.status_code
        return False, final, html, resp.status_code
    except requests.RequestException:
        return False, raw, "", 0


def classify_questionnaire_page(title: str, html: str, url: str) -> tuple[bool, str]:
    """Accept only official football / athletics recruiting questionnaires."""
    blob = f"{title} {url} {_page_title(html)}".lower()
    text = (html or "")[:20000].lower()
    if is_soft_404(url, html, 200):
        return False, "rejected_soft_404_or_dead_page"
    if any(bad in blob for bad in ("publicity", "media request", "credential", "ticket")):
        return False, "rejected_publicity_or_media_form"
    if "admission" in blob and "athlete" not in blob and "recruit" not in blob:
        return False, "rejected_generic_admissions_form"
    if any(bad in blob for bad in ("not found", "404", "new home", "help is here", "@title")):
        return False, "rejected_dead_or_placeholder_page"
    if "@title" in blob or blob.strip() in {"", "404"}:
        return False, "rejected_broken_form"
    footballish = (
        "football" in text
        or "football" in blob
        or "/football" in (url or "").lower()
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
    if footballish and recruitingish and (has_form or "prospective" in blob or "questionnaire" in blob):
        return True, "official_football_or_athletics_recruiting_questionnaire"
    if recruitingish and "athletics" in blob and "football" in text and has_form:
        return True, "official_athletics_prospective_athlete_form_with_football"
    return False, "rejected_not_football_recruiting_questionnaire"


def classify_staff_page(title: str, html: str, url: str) -> tuple[bool, str]:
    if is_soft_404(url, html, 200):
        return False, "rejected_soft_404_or_dead_page"
    blob = f"{title} {url}".lower()
    text = (html or "")[:16000].lower()
    if any(tok in blob for tok in ("not found", "404", "new home", "help is here", "@title")):
        return False, "rejected_dead_or_placeholder_page"
    if "football" not in blob and "football" not in text and "/football" not in (url or "").lower():
        return False, "rejected_not_football_staff"
    # Require coach/staff evidence in title or visible body — not only the URL path.
    title_l = (title or "").lower()
    if any(k in title_l for k in ("coach", "staff", "directory")) and "football" in f"{title_l} {text[:2000]}":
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


def athletics_base_for(program: FootballProgram) -> str:
    return absolute_https_url(program.athletics_url or program.football_program_url or program.institution_url)


def priority_bucket_for(
    program: FootballProgram,
    *,
    best_ids: set[str],
) -> str:
    if program.program_id in best_ids:
        return "1_best_target"
    state = (program.state_province or "").upper()
    if state == "CA":
        return "2_california"
    if state == "TX":
        return "3_texas"
    level = program.canonical_level
    if level == "college_d2":
        return "4_division_ii"
    if level == "naia":
        return "5_naia"
    if level == "juco":
        return "6_juco"
    if level == "cccaa":
        return "7_cccaa"
    if level in {"college_fbs", "college_fcs", "college_d3"}:
        return "8_remaining_ncaa"
    return "9_other"


def select_enrichment_batch(
    programs: list[FootballProgram],
    *,
    best_ids: Iterable[str] | None = None,
    limit: int = 150,
    already_ready: bool = False,
    tier_floors: dict[str, int] | None = None,
) -> list[tuple[FootballProgram, str]]:
    """Select up to `limit` programs needing path enrichment, with all-tier coverage.

    Priority: Best targets → California → Texas → D2 → NAIA → JUCO → CCCAA → remaining NCAA.
    Tier floors keep the batch from collapsing into a single state/tier while still
    preferring higher-priority programs inside each floor.
    """
    best = set(best_ids or [])
    floors = tier_floors or {
        "college_fbs": 10,
        "college_fcs": 10,
        "college_d2": 18,
        "college_d3": 12,
        "naia": 15,
        "juco": 12,
        "cccaa": 18,
    }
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
        bucket = priority_bucket_for(p, best_ids=best)
        rank = int(bucket.split("_", 1)[0])
        state = (p.state_province or "").upper()
        state_rank = 0 if state == "CA" else 1 if state == "TX" else 2
        return (rank, state_rank, p.program_id)

    scored = sorted(candidates, key=sort_key)
    selected: list[tuple[FootballProgram, str]] = []
    selected_ids: set[str] = set()

    def _add(p: FootballProgram) -> None:
        if p.program_id in selected_ids or len(selected) >= limit:
            return
        selected.append((p, priority_bucket_for(p, best_ids=best)))
        selected_ids.add(p.program_id)

    # 1) Best-target programs first.
    for p in scored:
        if p.program_id in best:
            _add(p)

    # 2) Tier floors (still ordered by global priority inside each tier).
    by_level: dict[str, list[FootballProgram]] = {lvl: [] for lvl in SUPPORTED_CANONICAL_LEVELS}
    for p in scored:
        by_level.setdefault(p.canonical_level, []).append(p)
    for level in SUPPORTED_CANONICAL_LEVELS:
        need = max(1, int(floors.get(level, 1)))
        have = sum(1 for p, _ in selected if p.canonical_level == level)
        for p in by_level.get(level, []):
            if have >= need or len(selected) >= limit:
                break
            if p.program_id in selected_ids:
                continue
            _add(p)
            have += 1

    # 3) Fill remainder by priority.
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


def enrich_one_program(
    program: FootballProgram,
    *,
    session: requests.Session | None = None,
    delay: float = 0.02,
    priority_bucket: str = "",
) -> EnrichmentRecord:
    sess = session or _session()
    checked_at = utc_now_iso()
    record = EnrichmentRecord(program=program, priority_bucket=priority_bucket, verified_at=checked_at)
    notes: list[str] = []

    base = athletics_base_for(program)
    if not base:
        program.manual_review_reason = program.manual_review_reason or "missing_institution_or_athletics_url"
        program.contact_readiness = "needs_manual_review"
        record.notes = "no_base_url"
        record.recheck_date = recheck_date_for(program.contact_readiness, checked_at)
        return record

    # Discover athletics URL when only institution is known (one quick attempt).
    if not program.athletics_url and program.institution_url:
        for path in ("/athletics", "/sports"):
            cand = absolute_https_url(urljoin(program.institution_url.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _status = fetch_html(sess, cand, delay=delay, timeout=6)
            if not ok or not same_official_family(final, program.institution_url):
                continue
            blob = f"{final} {(html or '')[:4000]}".lower()
            if "athletics" in blob or "sport" in blob or "football" in blob:
                program.athletics_url = final
                notes.append("athletics_url_discovered")
                base = final
                break

    base = athletics_base_for(program) or base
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
            record.notes = f"contact_path_batch_001={';'.join(notes)}; checked={checked_at}"
            program.notes = f"{(program.notes or '').strip()}; {record.notes}".strip("; ")
            record.recheck_date = recheck_date_for(program.contact_readiness, checked_at)
            return record

    football_html = ""

    # Priority 1: questionnaire
    if not program.recruiting_questionnaire_url:
        for path in QUESTIONNAIRE_PATHS:
            cand = absolute_https_url(urljoin(base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = fetch_html(sess, cand, delay=delay)
            if not ok or not same_official_family(final, base):
                continue
            title = _page_title(html)
            good, reason = classify_questionnaire_page(title, html, final)
            if not good:
                notes.append(f"questionnaire_rejected:{reason}")
                continue
            program.recruiting_questionnaire_url = final
            record.hits.append(PathHit(url=final, kind="questionnaire", title=title, notes=reason))
            notes.append(f"questionnaire_verified:{reason}")
            email, role = extract_role_based_recruiting_email(html)
            if email:
                record.recruiting_email = email
                record.contact_role = role
            break

    # Priority 2: staff directory
    if not program.football_staff_url:
        for path in STAFF_PATHS:
            cand = absolute_https_url(urljoin(base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = fetch_html(sess, cand, delay=delay)
            if not ok or not same_official_family(final, base):
                continue
            title = _page_title(html)
            good, reason = classify_staff_page(title, html, final)
            if not good:
                continue
            program.football_staff_url = final
            record.hits.append(PathHit(url=final, kind="staff", title=title, notes=reason))
            notes.append(f"staff_directory_verified:{reason}")
            email, role = extract_role_based_recruiting_email(html)
            if email and not record.recruiting_email:
                record.recruiting_email = email
                record.contact_role = role
                notes.append("published_recruiting_email_on_staff_page")
            for hit in extract_path_links(final, html):
                if hit.kind == "questionnaire" and not program.recruiting_questionnaire_url:
                    q_ok, q_final, q_html, _ = fetch_html(sess, hit.url, delay=delay)
                    if q_ok and same_official_family(q_final, base):
                        q_title = _page_title(q_html)
                        q_good, q_reason = classify_questionnaire_page(q_title, q_html, q_final)
                        if q_good:
                            program.recruiting_questionnaire_url = q_final
                            notes.append(f"questionnaire_from_staff_link:{q_reason}")
            break

    # Priority 3: football program page (and link harvest for questionnaire/camps)
    if not program.football_program_url:
        for path in FOOTBALL_PATHS:
            cand = absolute_https_url(urljoin(base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = fetch_html(sess, cand, delay=delay)
            if not ok or not same_official_family(final, base):
                continue
            title = _page_title(html)
            if "football" in f"{title} {final}".lower() or "football" in (html or "").lower()[:6000]:
                program.football_program_url = final
                football_html = html
                record.hits.append(PathHit(url=final, kind="football", title=title))
                notes.append("football_page_verified")
                break

    if program.football_program_url and not program.recruiting_questionnaire_url:
        if not football_html:
            ok_fb, _f, football_html, _ = fetch_html(sess, program.football_program_url, delay=delay)
            if not ok_fb:
                football_html = ""
        for hit in extract_path_links(program.football_program_url, football_html):
            if hit.kind == "questionnaire" and not program.recruiting_questionnaire_url:
                q_ok, q_final, q_html, _ = fetch_html(sess, hit.url, delay=delay)
                if not q_ok or not same_official_family(q_final, base):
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
                s_ok, s_final, s_html, _ = fetch_html(sess, hit.url, delay=delay)
                if s_ok and same_official_family(s_final, base):
                    s_title = _page_title(s_html)
                    s_good, s_reason = classify_staff_page(s_title, s_html, s_final)
                    if s_good:
                        program.football_staff_url = s_final
                        notes.append(f"staff_from_football_link:{s_reason}")

    # Optional camps probe only when still missing and we already have an actionable path.
    if not program.camps_url and (program.recruiting_questionnaire_url or program.football_staff_url):
        for path in CAMPS_PATHS:
            cand = absolute_https_url(urljoin(base.rstrip("/") + "/", path.lstrip("/")))
            ok, final, html, _ = fetch_html(sess, cand, delay=delay, timeout=6)
            if not ok or not same_official_family(final, base):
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

    enrich_note = f"contact_path_batch_001={';'.join(notes) or 'checked_no_actionable_path'}; checked={checked_at}"
    existing = (program.notes or "").strip()
    program.notes = f"{existing}; {enrich_note}".strip("; ")
    record.notes = enrich_note
    record.recheck_date = recheck_date_for(program.contact_readiness, checked_at)
    return record


def enrich_batch(
    selected: list[tuple[FootballProgram, str]],
    *,
    delay: float = 0.02,
    workers: int = 6,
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
                print(f"batch_001 progress {completed}/{total} ready_so_far={ready}", flush=True)

    # Preserve selection order for stable outputs.
    return [out_by_id[p.program_id] for p, _ in selected if p.program_id in out_by_id]
