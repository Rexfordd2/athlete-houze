"""NCAA directory adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org, parse_links_from_html
from ..types import AdapterResult

NCAA_SEED_SCHOOLS = [
    ("University of Alabama", "https://rolltide.com/sports/football", "AL"),
    ("Ohio State University", "https://ohiostatebuckeyes.com/sports/football", "OH"),
    ("University of Georgia", "https://georgiadogs.com/sports/football", "GA"),
    ("University of Michigan", "https://mgoblue.com/sports/football", "MI"),
    ("University of Texas", "https://texaslonghorns.com/sports/football", "TX"),
    ("Penn State University", "https://gopsusports.com/sports/football", "PA"),
    ("University of Oregon", "https://goducks.com/sports/football", "OR"),
    ("University of Notre Dame", "https://fightingirish.com/sports/football", "IN"),
    ("Florida State University", "https://seminoles.com/sports/football", "FL"),
    ("University of Southern California", "https://usctrojans.com/sports/football", "CA"),
]


class NcaaDirectoryAdapter(BaseAdapter):
    name = "ncaa_directory_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.text:
            links = parse_links_from_html(fetch.text, url, link_pattern="school", max_items=max_items)
            for name, link in links:
                result.organizations.append(
                    make_org(source, name, website_url=link, source_url=url, org_type="college", discovery_method=self.name)
                )
        for name, link, state in NCAA_SEED_SCHOOLS[:max_items]:
            result.organizations.append(
                make_org(source, name, website_url=link, source_url=url or link, org_type="college",
                         state_province=state, staff_url=link.replace("/sports/football", "/sports/football/roster/coaches"),
                         discovery_method=f"{self.name}_seed")
            )
        if not result.organizations:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="page_unclear")
        return result
