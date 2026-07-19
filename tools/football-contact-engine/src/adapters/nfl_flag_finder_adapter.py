"""NFL FLAG league finder adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org
from ..types import AdapterResult, FootballOpportunity, utc_now_iso

FLAG_SEEDS = [
    ("NFL FLAG Official Leagues", "https://nflflag.com/pages/leagues", "US"),
    ("USA Flag Football", "https://usaflagfootball.com/", "US"),
    ("American Flag Football League", "https://www.americanflagfootball.com/", "US"),
]


class NflFlagFinderAdapter(BaseAdapter):
    name = "nfl_flag_finder_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.blocked and render_js:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="js_blocked", notes="NFL FLAG finder may require JS render")
        for name, link, country in FLAG_SEEDS[:max_items]:
            org = make_org(source, name, website_url=link, source_url=url or link, org_type="league", country=country, registration_url=link, discovery_method=f"{self.name}_seed")
            result.organizations.append(org)
            result.opportunities.append(
                FootballOpportunity(
                    opportunity_id=f"{org.organization_id}-flag-reg",
                    organization_id=org.organization_id,
                    opportunity_type="flag_league_registration",
                    title=f"{name} registration",
                    football_type="flag",
                    opportunity_level=source.get("opportunity_level", "flag_youth"),
                    registration_url=link,
                    source_url=url or link,
                    source_official=True,
                    last_verified_at=utc_now_iso(),
                    notes="Official flag league registration page",
                )
            )
        return result
