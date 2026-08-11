"""HTTP helpers for program-registry adapters.

Respects robots.txt intent. Avoids the engine-wide robots cache failure mode where
an unread/failed RobotFileParser blocks all paths.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import requests

from ..config import USER_AGENT


@dataclass
class RegistryFetchResult:
    url: str
    status_code: int = 0
    text: str = ""
    blocked: bool = False
    error: str = ""
    retrieved_at: str = ""


_robots_parsed: dict[str, RobotFileParser] = {}


def _origin(url: str) -> str:
    parsed = urlparse(url)
    return f"{parsed.scheme}://{parsed.netloc}"


def robots_allows(url: str, user_agent: str = USER_AGENT) -> bool:
    origin = _origin(url)
    if origin not in _robots_parsed:
        rp = RobotFileParser()
        robots_url = urljoin(origin + "/", "robots.txt")
        try:
            resp = requests.get(
                robots_url,
                headers={"User-Agent": user_agent},
                timeout=15,
                allow_redirects=True,
            )
            if resp.status_code >= 400:
                # Fail closed for registry builds when robots cannot be read.
                _robots_parsed[origin] = rp
                return False
            rp.parse(resp.text.splitlines())
            _robots_parsed[origin] = rp
        except requests.RequestException:
            return False
    rp = _robots_parsed[origin]
    # Prefer explicit UA; fall back to * semantics.
    if rp.can_fetch(user_agent, url):
        return True
    return rp.can_fetch("*", url)


def fetch_registry_url(
    url: str,
    *,
    delay: float = 0.0,
    timeout: int = 45,
    require_robots: bool = True,
) -> RegistryFetchResult:
    from ..types import utc_now_iso

    if delay > 0:
        time.sleep(delay)
    if require_robots and not robots_allows(url):
        return RegistryFetchResult(
            url=url,
            blocked=True,
            error="robots_disallowed",
            retrieved_at=utc_now_iso(),
        )
    try:
        resp = requests.get(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json,text/html,*/*"},
            timeout=timeout,
            allow_redirects=True,
        )
        if resp.status_code >= 400:
            return RegistryFetchResult(
                url=url,
                status_code=resp.status_code,
                error=f"http_{resp.status_code}",
                retrieved_at=utc_now_iso(),
            )
        return RegistryFetchResult(
            url=str(resp.url),
            status_code=resp.status_code,
            text=resp.text or "",
            retrieved_at=utc_now_iso(),
        )
    except requests.RequestException as exc:
        return RegistryFetchResult(
            url=url,
            error=str(exc),
            retrieved_at=utc_now_iso(),
        )


def absolute_https_url(raw: str) -> str:
    value = (raw or "").strip()
    if not value:
        return ""
    if value.startswith("//"):
        value = "https:" + value
    if not re_has_scheme(value):
        value = "https://" + value.lstrip("/")
    if value.startswith("http://"):
        value = "https://" + value[len("http://") :]
    return value.rstrip("/")


def re_has_scheme(value: str) -> bool:
    return "://" in value
