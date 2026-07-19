"""Generic staff page adapter."""

from __future__ import annotations

from ..confidence import score_contact
from ..parsers.contact_parser import parse_html_contacts
from .base import BaseAdapter
from ._helpers import add_manual_review, fetch_and_log, make_org
from ..types import AdapterResult


class GenericStaffPageAdapter(BaseAdapter):
    name = "generic_staff_page_adapter"

    def discover(self, source, *, delay=0, render_js=False, max_items=50) -> AdapterResult:
        result = AdapterResult()
        url = source.get("directory_url") or source.get("staff_url") or source.get("base_url")
        if not url:
            add_manual_review(result, attempted_url="", source_id=source.get("source_id", ""), reason="no_staff_url")
            return result
        org = make_org(source, source.get("source_name", "Organization"), website_url=source.get("base_url", ""), staff_url=url, source_url=url, org_type="college")
        result.organizations.append(org)
        fetch = fetch_and_log(result, command="crawl-contacts", source_id=source.get("source_id", ""), url=url, delay=delay, render_js=render_js)
        if fetch.blocked or not fetch.text:
            add_manual_review(result, attempted_url=url, source_id=source.get("source_id", ""), organization_name=org.organization_name, reason="fetch_failed" if not fetch.blocked else "robots_blocked")
            return result
        contacts, opps = parse_html_contacts(
            fetch.text, page_url=url, organization_id=org.organization_id,
            organization_name=org.organization_name, organization_type=org.organization_type,
            football_type=org.football_type, opportunity_level=org.opportunity_level,
            country=org.country, source_official=org.source_official,
        )
        for c in contacts[:max_items]:
            c.confidence = score_contact(c)
            result.contacts.append(c)
        result.opportunities.extend(opps[:max_items])
        return result
