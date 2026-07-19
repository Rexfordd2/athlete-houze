"""NFHS state association adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org, parse_links_from_html
from ..types import AdapterResult

NFHS_STATE_SEEDS = [
    ("California Interscholastic Federation", "https://www.cifstate.org/", "CA"),
    ("University Interscholastic League (Texas)", "https://www.uiltexas.org/", "TX"),
    ("Florida High School Athletic Association", "https://fhsaa.com/", "FL"),
    ("Georgia High School Association", "https://www.ghsa.net/", "GA"),
    ("Ohio High School Athletic Association", "https://www.ohsaa.org/", "OH"),
    ("Pennsylvania Interscholastic Athletic Association", "https://www.piaa.org/", "PA"),
    ("New York State Public High School Athletic Association", "https://www.nysphsaa.org/", "NY"),
    ("Michigan High School Athletic Association", "https://www.mhsaa.com/", "MI"),
]


class NfhsStateAssociationAdapter(BaseAdapter):
    name = "nfhs_state_association_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.text:
            for name, link in parse_links_from_html(fetch.text, url, max_items=max_items):
                if any(k in name.lower() for k in ("association", "federation", "league", "state")):
                    result.organizations.append(make_org(source, name, website_url=link, source_url=url, org_type="high_school", discovery_method=self.name))
        for name, link, state in NFHS_STATE_SEEDS:
            result.organizations.append(make_org(source, name, website_url=link, source_url=url or link, org_type="high_school", state_province=state, discovery_method=f"{self.name}_seed"))
        if not result.organizations:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="page_unclear")
        return result
