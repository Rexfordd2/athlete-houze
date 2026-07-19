"""HTTP fetch utilities with robots.txt respect."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import requests

from .config import USER_AGENT


@dataclass
class FetchResult:
    url: str
    status_code: int = 0
    text: str = ""
    blocked: bool = False
    error: str = ""
    duration_ms: int = 0


_robots_cache: dict[str, RobotFileParser] = {}


def source_domain(url: str) -> str:
    try:
        return urlparse(url).netloc.lower().replace("www.", "")
    except Exception:
        return ""


def _get_robots(base_url: str) -> RobotFileParser:
    parsed = urlparse(base_url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    if origin not in _robots_cache:
        rp = RobotFileParser()
        robots_url = urljoin(origin + "/", "robots.txt")
        rp.set_url(robots_url)
        try:
            rp.read()
        except Exception:
            pass
        _robots_cache[origin] = rp
    return _robots_cache[origin]


def robots_allowed(url: str, user_agent: str = USER_AGENT) -> bool:
    try:
        parsed = urlparse(url)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        rp = _get_robots(origin)
        return rp.can_fetch(user_agent, url)
    except Exception:
        return True


def probe_url(
    url: str,
    *,
    delay: float = 0,
    timeout: int = 8,
) -> FetchResult:
    """Lightweight URL probe — HEAD first, GET fallback for ambiguous responses."""
    start = time.time()
    if delay > 0:
        time.sleep(delay)
    if not robots_allowed(url):
        return FetchResult(
            url=url,
            blocked=True,
            error="robots_disallowed",
            duration_ms=int((time.time() - start) * 1000),
        )
    headers = {"User-Agent": USER_AGENT}
    try:
        resp = requests.head(url, headers=headers, timeout=timeout, allow_redirects=True)
        duration = int((time.time() - start) * 1000)
        if resp.status_code in (405, 501) or (resp.status_code < 400 and not resp.headers.get("Content-Type")):
            resp = requests.get(url, headers=headers, timeout=timeout, allow_redirects=True)
            duration = int((time.time() - start) * 1000)
        if resp.status_code >= 400:
            return FetchResult(url=url, status_code=resp.status_code, error=f"http_{resp.status_code}", duration_ms=duration)
        text = ""
        if resp.request.method == "GET" and hasattr(resp, "text"):
            text = resp.text[:5000]
        return FetchResult(url=url, status_code=resp.status_code, text=text, duration_ms=duration)
    except requests.RequestException as exc:
        return FetchResult(url=url, error=str(exc), duration_ms=int((time.time() - start) * 1000))


def fetch_url(
    url: str,
    *,
    delay: float = 0,
    timeout: int = 10,
    render_js: bool = False,
) -> FetchResult:
    start = time.time()
    if delay > 0:
        time.sleep(delay)
    if not robots_allowed(url):
        return FetchResult(
            url=url,
            blocked=True,
            error="robots_disallowed",
            duration_ms=int((time.time() - start) * 1000),
        )
    if render_js:
        return FetchResult(
            url=url,
            blocked=True,
            error="js_render_not_available_locally",
            duration_ms=int((time.time() - start) * 1000),
        )
    try:
        resp = requests.get(
            url,
            headers={"User-Agent": USER_AGENT},
            timeout=timeout,
            allow_redirects=True,
        )
        duration = int((time.time() - start) * 1000)
        if resp.status_code >= 400:
            return FetchResult(
                url=url,
                status_code=resp.status_code,
                error=f"http_{resp.status_code}",
                duration_ms=duration,
            )
        return FetchResult(
            url=url,
            status_code=resp.status_code,
            text=resp.text,
            duration_ms=duration,
        )
    except requests.RequestException as exc:
        return FetchResult(
            url=url,
            error=str(exc),
            duration_ms=int((time.time() - start) * 1000),
        )


EMAIL_PATTERN = re.compile(
    r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}",
)
PHONE_PATTERN = re.compile(
    r"(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}",
)
OBFUSCATED_EMAIL_PATTERN = re.compile(
    r"([a-zA-Z0-9._%+\-]+)\s*(?:\[at\]|\(at\)| at )\s*([a-zA-Z0-9.\-]+)\s*(?:\[dot\]|\(dot\)| dot )\s*([a-zA-Z]{2,})",
    re.IGNORECASE,
)

TITLE_KEYWORDS: dict[str, str] = {
    "head coach": "head_coach",
    "offensive coordinator": "position_coach",
    "defensive coordinator": "position_coach",
    "special teams coordinator": "position_coach",
    "assistant coach": "position_coach",
    "recruiting coordinator": "recruiting",
    "director of recruiting": "recruiting",
    "player personnel": "player_personnel",
    "general manager": "general_manager",
    "owner": "owner",
    "commissioner": "league_operator",
    "league director": "league_operator",
    "camp director": "camp_director",
    "athletic director": "athletic_director",
    "football contact": "general_contact",
    "flag football director": "league_operator",
    "league organizer": "league_operator",
}

FOOTBALL_TERMS = frozenset({
    "football", "gridiron", "flag football", "tackle", "tryout", "recruiting",
    "roster", "camp", "combine", "showcase", "questionnaire",
})


def deobfuscate_email(text: str) -> list[str]:
    emails = EMAIL_PATTERN.findall(text)
    for match in OBFUSCATED_EMAIL_PATTERN.finditer(text):
        emails.append(f"{match.group(1)}@{match.group(2)}.{match.group(3)}")
    return list(dict.fromkeys(emails))


def extract_phones(text: str) -> list[str]:
    return list(dict.fromkeys(PHONE_PATTERN.findall(text)))


def infer_role_bucket(title: str) -> str:
    lower = title.lower()
    for keyword, bucket in TITLE_KEYWORDS.items():
        if keyword in lower:
            return bucket
    if "coach" in lower:
        return "position_coach"
    if "recruit" in lower:
        return "recruiting"
    return "unknown"


def is_football_relevant(text: str) -> bool:
    lower = text.lower()
    return any(term in lower for term in FOOTBALL_TERMS)
