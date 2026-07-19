"""League team directory adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org, parse_links_from_html
from ..types import AdapterResult

LEAGUE_TEAM_SEEDS: dict[str, list[tuple[str, str]]] = {
    "nfl": [
        ("Arizona Cardinals", "https://www.azcardinals.com/"),
        ("Atlanta Falcons", "https://www.atlantafalcons.com/"),
        ("Baltimore Ravens", "https://www.baltimoreravens.com/"),
        ("Buffalo Bills", "https://www.buffalobills.com/"),
        ("Carolina Panthers", "https://www.panthers.com/"),
        ("Chicago Bears", "https://www.chicagobears.com/"),
        ("Cincinnati Bengals", "https://www.bengals.com/"),
        ("Cleveland Browns", "https://www.clevelandbrowns.com/"),
    ],
    "ufl": [
        ("Birmingham Stallions", "https://www.theufl.com/teams/birmingham-stallions"),
        ("Houston Roughnecks", "https://www.theufl.com/teams/houston-roughnecks"),
        ("Michigan Panthers", "https://www.theufl.com/teams/michigan-panthers"),
    ],
    "cfl": [
        ("BC Lions", "https://www.bclions.com/"),
        ("Calgary Stampeders", "https://www.stampeders.com/"),
        ("Edmonton Elks", "https://www.goelks.com/"),
    ],
    "ifl": [
        ("Arizona Rattlers", "https://www.azrattlers.com/"),
        ("Massachusetts Pirates", "https://www.masspiratesfootball.com/"),
    ],
    "elf": [
        ("Frankfurt Galaxy", "https://www.europeanleague.football/en/teams/frankfurt-galaxy"),
        ("Vienna Vikings", "https://www.europeanleague.football/en/teams/vienna-vikings"),
    ],
}


class LeagueTeamDirectoryAdapter(BaseAdapter):
    name = "league_team_directory_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.text:
            for name, link in parse_links_from_html(fetch.text, url, link_pattern="team", max_items=max_items):
                result.organizations.append(make_org(source, name, website_url=link, source_url=url, org_type="franchise", discovery_method=self.name))
        seeds = LEAGUE_TEAM_SEEDS.get(source.get("source_id", ""), [])
        for name, link in seeds[:max_items]:
            result.organizations.append(
                make_org(source, name, website_url=link, source_url=url or link, org_type="franchise",
                         staff_url=f"{link.rstrip('/')}/team/football-operations" if "nfl" in source.get("source_id", "") else link,
                         tryout_url=f"{link.rstrip('/')}/community/tryouts" if "nfl" in source.get("source_id", "") else "",
                         discovery_method=f"{self.name}_seed")
            )
        if not result.organizations:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="page_unclear")
        return result
