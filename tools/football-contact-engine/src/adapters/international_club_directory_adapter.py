"""International club directory adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import make_org
from ..types import AdapterResult

INTL_CLUB_SEEDS = [
    ("Frankfurt Galaxy (ELF)", "https://www.europeanleague.football/en/teams/frankfurt-galaxy", "DE"),
    ("Vienna Vikings (ELF)", "https://www.europeanleague.football/en/teams/vienna-vikings", "AT"),
    ("Barcelona Dragons (ELF)", "https://www.europeanleague.football/en/teams/barcelona-dragons", "ES"),
    ("London Warriors (BAFA)", "https://www.britishamericanfootball.org", "GB"),
]


class InternationalClubDirectoryAdapter(BaseAdapter):
    name = "international_club_directory_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        for name, link, country in INTL_CLUB_SEEDS[:max_items]:
            result.organizations.append(make_org(source, name, website_url=link, source_url=link, org_type="club", country=country, discovery_method=f"{self.name}_seed"))
        return result
