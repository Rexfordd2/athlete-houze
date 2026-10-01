"""NAIA directory adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org, parse_links_from_html
from ..types import AdapterResult

NAIA_SEEDS = [
    ("Lindsey Wilson College", "https://lindseywilson.edu/athletics", "KY"),
    ("Morningside University", "https://www.morningside.edu/athletics", "IA"),
    ("Grand View University", "https://www.grandview.edu/athletics", "IA"),
    ("Keiser University", "https://www.keiseruniversity.edu/athletics", "FL"),
    ("Indiana Wesleyan University", "https://www.indwes.edu/athletics", "IN"),
]


class NaiaDirectoryAdapter(BaseAdapter):
    name = "naia_directory_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.text:
            for name, link in parse_links_from_html(fetch.text, url, max_items=max_items):
                result.organizations.append(make_org(source, name, website_url=link, source_url=url, org_type="college", discovery_method=self.name))
        for name, link, state in NAIA_SEEDS:
            result.organizations.append(make_org(source, name, website_url=link, source_url=url or link, org_type="college", state_province=state, discovery_method=f"{self.name}_seed"))
        if not result.organizations:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="page_unclear")
        return result
