"""National federation adapter."""

from __future__ import annotations

from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org, parse_links_from_html
from ..types import AdapterResult

FEDERATION_SEEDS = [
    ("IFAF", "https://www.americanfootball.sport", "INT"),
    ("USA Football", "https://www.usafootball.com", "US"),
    ("British American Football Association", "https://www.britishamericanfootball.org", "GB"),
    ("American Football Verband Germany", "https://www.american-football-verband.de", "DE"),
    ("Federation Francaise de Football Americain", "https://www.fffa.org", "FR"),
    ("Japan American Football Association", "https://www.americanfootball.jp", "JP"),
    ("Gridiron Australia", "https://www.gridironaustralia.org.au", "AU"),
    ("Confederacao Brasileira de Futebol Americano", "https://www.cbfa.com.br", "BR"),
    ("Federacion Mexicana de Futbol Americano", "https://www.fmfam.org.mx", "MX"),
]


class NationalFederationAdapter(BaseAdapter):
    name = "national_federation_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("base_url")
        fetch = fetch_and_log(result, command="build-seeds", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.text:
            for name, link in parse_links_from_html(fetch.text, url, max_items=max_items):
                result.organizations.append(make_org(source, name, website_url=link, source_url=url, org_type="federation", discovery_method=self.name))
        country = source.get("country", "")
        for name, link, c in FEDERATION_SEEDS:
            if country and country not in ("INT", "") and c != country:
                continue
            result.organizations.append(make_org(source, name, website_url=link, source_url=url or link, org_type="federation", country=c, discovery_method=f"{self.name}_seed"))
        if not result.organizations:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), reason="page_unclear")
        return result
