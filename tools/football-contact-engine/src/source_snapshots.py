"""Source page snapshot tracking for contact verification proof."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from typing import Any

from .config import OUTPUT_SOURCE_SNAPSHOTS, ensure_dirs
from .csv_io import SOURCE_SNAPSHOT_FIELDNAMES, read_csv, write_csv
from .http_client import deobfuscate_email, extract_phones, fetch_url
from .types import utc_now_iso
from .verification import page_hash

DEBUG_STORE_FULL_HTML = os.environ.get("FOOTBALL_ENGINE_DEBUG_HTML", "").lower() in ("1", "true", "yes")


@dataclass
class SourceSnapshot:
    source_url: str = ""
    final_url: str = ""
    http_status: str = ""
    fetched_at: str = field(default_factory=utc_now_iso)
    content_type: str = ""
    page_title: str = ""
    text_excerpt: str = ""
    page_hash: str = ""
    emails_found: str = ""
    phones_found: str = ""
    names_found: str = ""
    links_found: str = ""
    robots_allowed: str = "true"
    render_js_used: str = "false"
    parser_used: str = "beautifulsoup"
    error_type: str = ""
    error_message: str = ""

    def to_row(self) -> dict[str, str]:
        return {
            "source_url": self.source_url,
            "final_url": self.final_url,
            "http_status": self.http_status,
            "fetched_at": self.fetched_at,
            "content_type": self.content_type,
            "page_title": self.page_title,
            "text_excerpt": self.text_excerpt[:500] if self.text_excerpt else "",
            "page_hash": self.page_hash,
            "emails_found": self.emails_found,
            "phones_found": self.phones_found,
            "names_found": self.names_found,
            "links_found": self.links_found,
            "robots_allowed": self.robots_allowed,
            "render_js_used": self.render_js_used,
            "parser_used": self.parser_used,
            "error_type": self.error_type,
            "error_message": self.error_message,
        }

    def as_dict(self) -> dict[str, Any]:
        row = self.to_row()
        return {
            **row,
            "emails_found": [e.strip() for e in row["emails_found"].split("|") if e.strip()],
            "phones_found": [p.strip() for p in row["phones_found"].split("|") if p.strip()],
            "names_found": [n.strip() for n in row["names_found"].split("|") if n.strip()],
        }


def _extract_title(html: str) -> str:
    m = re.search(r"<title[^>]*>([^<]+)</title>", html, re.I)
    return m.group(1).strip()[:200] if m else ""


def _text_excerpt(html: str, limit: int = 500) -> str:
    text = re.sub(r"<script[^>]*>.*?</script>", " ", html, flags=re.I | re.S)
    text = re.sub(r"<style[^>]*>.*?</style>", " ", text, flags=re.I | re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def _extract_names(html: str) -> list[str]:
    names: list[str] = []
    for m in re.finditer(r'class="[^"]*coach[^"]*"[^>]*>([^<]{3,60})<', html, re.I):
        names.append(m.group(1).strip())
    return names[:20]


def fetch_source_snapshot(
    url: str,
    *,
    delay: float = 0,
    render_js: bool = False,
) -> SourceSnapshot:
    snap = SourceSnapshot(source_url=url, render_js_used="true" if render_js else "false")
    if not url:
        snap.error_type = "no_url"
        snap.error_message = "Missing source URL"
        return snap

    result = fetch_url(url, delay=delay, render_js=render_js)
    snap.final_url = result.url
    snap.http_status = str(result.status_code or 0)

    if result.blocked:
        snap.robots_allowed = "false"
        snap.error_type = "robots_blocked"
        snap.error_message = result.error or "robots.txt disallowed"
        return snap

    if result.error:
        snap.error_type = result.error
        snap.error_message = result.error
        return snap

    html = result.text
    if not html and render_js:
        snap.error_type = "js_render_not_available_locally"
        snap.error_message = "JS rendering not available"
        return snap

    snap.page_title = _extract_title(html)
    snap.text_excerpt = _text_excerpt(html)
    snap.page_hash = page_hash(html if DEBUG_STORE_FULL_HTML else snap.text_excerpt)
    emails = deobfuscate_email(html)
    phones = extract_phones(html)
    snap.emails_found = "|".join(emails[:10])
    snap.phones_found = "|".join(phones[:5])
    snap.names_found = "|".join(_extract_names(html))
    snap.content_type = "text/html"
    return snap


def load_snapshots() -> list[dict[str, str]]:
    return read_csv(OUTPUT_SOURCE_SNAPSHOTS)


def save_snapshots(rows: list[dict[str, str]]) -> None:
    ensure_dirs()
    write_csv(OUTPUT_SOURCE_SNAPSHOTS, rows, SOURCE_SNAPSHOT_FIELDNAMES)


def append_snapshot(snapshot: SourceSnapshot) -> None:
    existing = load_snapshots()
    existing.append(snapshot.to_row())
    save_snapshots(existing)


def snapshot_by_url(url: str) -> dict[str, Any] | None:
    if not url:
        return None
    for row in reversed(load_snapshots()):
        if row.get("source_url") == url or row.get("final_url") == url:
            return {
                **row,
                "emails_found": [e.strip() for e in row.get("emails_found", "").split("|") if e.strip()],
                "phones_found": [p.strip() for p in row.get("phones_found", "").split("|") if p.strip()],
                "names_found": [n.strip() for n in row.get("names_found", "").split("|") if n.strip()],
            }
    return None
