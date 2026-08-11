"""NJCAA directory adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org
from ..types import AdapterResult

NJCAA_SEEDS = [
    ("Iowa Western Community College", "https://www.iwcc.edu/athletics", "IA"),
    ("Blinn College", "https://www.blinn.edu/athletics", "TX"),
    ("Garden City Community College", "https://www.gcccks.edu/athletics", "KS"),
    ("Hutchinson Community College", "https://www.hutchcc.edu/athletics", "KS"),
    ("Snow College", "https://www.snow.edu/athletics", "UT"),
]


class NjcaaDirectoryAdapter(BaseAdapter):
    name = "njcaa_directory_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        for name, link, state in NJCAA_SEEDS[:max_items]:
            result.organizations.append(make_org(source, name, website_url=link, source_url=url or link, org_type="college", state_province=state, discovery_method=f"{self.name}_seed"))
        if not result.organizations:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="page_unclear")
        return result
