"""High school directory adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import make_org
from ..types import AdapterResult


class HighSchoolDirectoryAdapter(BaseAdapter):
    name = "high_school_directory_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        result.organizations.append(
            make_org(source, "Public High School Athletics Directory (state association first)",
                     website_url=source.get("directory_url", ""), source_url=source.get("directory_url", ""),
                     org_type="high_school", notes="Use state association directories; do not scrape student data")
        )
        return result
