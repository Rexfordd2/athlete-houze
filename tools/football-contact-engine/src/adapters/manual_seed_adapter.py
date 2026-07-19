"""Manual seed adapter with curated official organizations."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import make_org
from ..types import AdapterResult, FootballContact, FootballOpportunity, utc_now_iso


MANUAL_ORGS = [
    ("University of Washington", "college", "college_fbs", "tackle", "https://gohuskies.com/sports/football", "US", "WA", "Seattle"),
    ("Boise State University", "college", "college_fbs", "tackle", "https://broncosports.com/sports/football", "US", "ID", "Boise"),
    ("James Madison University", "college", "college_fcs", "tackle", "https://jmusports.com/sports/football", "US", "VA", "Harrisonburg"),
    ("North Dakota State University", "college", "college_fcs", "tackle", "https://gobison.com/sports/football", "US", "ND", "Fargo"),
    ("Ferris State University", "college", "college_d2", "tackle", "https://ferrisstatebulldogs.com/sports/football", "US", "MI", "Big Rapids"),
    ("Mount Union College", "college", "college_d3", "tackle", "https://athletics.mountunion.edu/sports/football", "US", "OH", "Alliance"),
    ("Arizona Rattlers", "franchise", "indoor_arena", "tackle", "https://www.azrattlers.com/", "US", "AZ", "Phoenix"),
    ("Sioux Falls Storm", "team", "semi_pro", "tackle", "https://www.siouxfallsstorm.com/", "US", "SD", "Sioux Falls"),
    ("Triangle Football Club", "team", "adult_amateur", "tackle", "https://www.americanfootballinternational.com/", "US", "NC", "Raleigh"),
    ("Seattle Parks Adult Flag League", "league", "adult_recreational", "flag", "https://www.seattle.gov/parks", "US", "WA", "Seattle"),
    ("Chicago Park District Flag Football", "league", "adult_recreational", "flag", "https://www.chicagoparkdistrict.com/", "US", "IL", "Chicago"),
    ("European League of Football", "league", "international_league", "tackle", "https://www.europeanleague.football/", "EU", "", ""),
    ("Mexico LFA", "league", "international_league", "tackle", "https://www.lfa.mx/", "MX", "", ""),
    ("Japan X-League", "league", "international_league", "tackle", "https://www.americanfootball.jp/", "JP", "", ""),
]


class ManualSeedAdapter(BaseAdapter):
    name = "manual_seed_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        for row in MANUAL_ORGS[:max_items]:
            name, org_type, level, fb_type, url, country, state, city = row
            org = make_org(
                source, name, org_type=org_type, website_url=url, source_url=url,
                country=country, state_province=state, city=city,
                football_url=url, discovery_method=self.name,
            )
            org.football_type = fb_type
            org.opportunity_level = level
            result.organizations.append(org)
        return result
