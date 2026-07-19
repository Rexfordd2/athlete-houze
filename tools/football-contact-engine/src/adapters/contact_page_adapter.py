"""Contact page adapter."""

from __future__ import annotations

from ..confidence import score_contact, score_opportunity
from ..parsers.contact_parser import parse_html_contacts
from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log
from ..csv_io import read_csv
from ..types import AdapterResult, row_to_org


class ContactPageAdapter(BaseAdapter):
    name = "contact_page_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        return AdapterResult()

    def crawl_organizations(self, org_rows: list[dict[str, str]], *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        for row in org_rows[:max_items]:
            org = row_to_org(row)
            url_fields = [
                ("staff_url", "football_staff_directory"),
                ("staff_url", "staff_directory"),
                ("recruiting_url", "recruiting_questionnaire"),
                ("recruiting_url", "prospect_form"),
                ("camps_url", "camps_tryout_form"),
                ("tryout_url", "tryout_registration"),
                ("registration_url", "league_registration"),
                ("contact_url", "team_contact_form"),
                ("football_url", "football_staff_directory"),
                ("website_url", "general_athletics"),
            ]
            seen_urls: set[str] = set()
            urls_to_crawl: list[tuple[str, str]] = []
            for field, _path_hint in url_fields:
                url = getattr(org, field, "") or row.get(field, "")
                if url and url not in seen_urls:
                    seen_urls.add(url)
                    urls_to_crawl.append((url, field))

            if not urls_to_crawl:
                add_manual_review(result, attempted_url="", source_id="", organization_name=org.organization_name, reason="no_contact_url")
                continue

            for url, url_field in urls_to_crawl[:10]:
                fetch = fetch_and_log(result, command="crawl-contact-lake", source_id=org.organization_id, url=url, delay=delay, render_js=render_js)
                if fetch.blocked:
                    add_manual_review(result, attempted_url=url, source_id=org.organization_id, organization_name=org.organization_name, reason="robots_blocked")
                    continue
                if not fetch.text:
                    add_manual_review(result, attempted_url=url, source_id=org.organization_id, organization_name=org.organization_name, reason="fetch_failed", notes=fetch.error)
                    continue
                contacts, opps = parse_html_contacts(
                    fetch.text, page_url=url, organization_id=org.organization_id,
                    organization_name=org.organization_name, organization_type=org.organization_type,
                    football_type=org.football_type, opportunity_level=org.opportunity_level,
                    country=org.country, state_province=org.state_province, city=org.city,
                    source_official=org.source_official,
                )
                for c in contacts:
                    c.confidence = score_contact(c)
                    c.notes = f"{c.notes} · crawled_from={url_field}".strip(" ·")
                    result.contacts.append(c)
                for o in opps:
                    o.confidence = score_opportunity(o)
                    result.opportunities.append(o)
        return result
