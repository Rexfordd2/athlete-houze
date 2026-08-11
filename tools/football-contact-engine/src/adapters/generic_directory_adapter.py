"""Generic directory adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org, parse_links_from_html
from ..types import AdapterResult


class GenericDirectoryAdapter(BaseAdapter):
    name = "generic_directory_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        if not url:
            add_manual_review(result, attempted_url="", source_id=source.get("source_id", ""), reason="no_directory_url")
            return result
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.blocked:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="robots_blocked")
            return result
        if not fetch.text:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="fetch_failed", notes=fetch.error)
            return result
        links = parse_links_from_html(fetch.text, url, max_items=max_items)
        if not links:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="page_unclear", notes="No directory links parsed")
            return result
        for name, link in links:
            result.organizations.append(
                make_org(source, name, website_url=link, source_url=url, org_type="unknown", discovery_method=self.name)
            )
        return result
