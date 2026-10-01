"""Contact page parsing utilities."""

from __future__ import annotations

import re
from typing import Optional
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

from ..http_client import (
    deobfuscate_email,
    extract_phones,
    infer_role_bucket,
    is_football_relevant,
    source_domain,
)
from ..types import FootballContact, FootballOpportunity, utc_now_iso


def parse_html_contacts(
    html: str,
    *,
    page_url: str,
    organization_id: str,
    organization_name: str,
    organization_type: str = "unknown",
    football_type: str = "unknown",
    opportunity_level: str = "unknown",
    country: str = "",
    state_province: str = "",
    city: str = "",
    source_official: bool = True,
) -> tuple[list[FootballContact], list[FootballOpportunity]]:
    soup = BeautifulSoup(html, "lxml")
    contacts: list[FootballContact] = []
    opportunities: list[FootballOpportunity] = []
    seen: set[str] = set()
    domain = source_domain(page_url)

    for a in soup.find_all("a", href=True):
        href = a["href"]
        text = a.get_text(" ", strip=True)
        full_url = urljoin(page_url, href)

        if href.startswith("mailto:"):
            email = href.replace("mailto:", "").split("?")[0].strip()
            key = f"email:{email.lower()}"
            if key in seen:
                continue
            seen.add(key)
            title = _infer_title_from_context(a)
            contacts.append(
                FootballContact(
                    contact_id=f"{organization_id}-mail-{len(contacts)+1}",
                    organization_id=organization_id,
                    organization_name=organization_name,
                    organization_type=organization_type,
                    football_type=football_type,
                    opportunity_level=opportunity_level,
                    country=country,
                    state_province=state_province,
                    city=city,
                    contact_name=text if "@" not in text else "",
                    title=title,
                    role_bucket=infer_role_bucket(title),
                    email=email,
                    source_url=page_url,
                    source_domain=domain,
                    source_official=source_official,
                    contact_allowed=True,
                    outreach_allowed=False,
                    last_verified_at=utc_now_iso(),
                    notes="Parsed from mailto link on public page",
                )
            )

        lower_href = href.lower()
        lower_text = text.lower()
        if any(k in lower_href or k in lower_text for k in ("tryout", "open-tryout", "try-outs")):
            opportunities.append(
                _make_opportunity(
                    organization_id, "tryout", text or "Tryout", full_url, page_url,
                    football_type, opportunity_level, source_official,
                )
            )
        if any(k in lower_href or k in lower_text for k in ("register", "registration", "sign-up", "signup")):
            opportunities.append(
                _make_opportunity(
                    organization_id, "registration", text or "Registration", full_url, page_url,
                    football_type, opportunity_level, source_official,
                )
            )
        if any(k in lower_href or k in lower_text for k in ("recruit", "questionnaire", "prospect")):
            opportunities.append(
                _make_opportunity(
                    organization_id, "recruiting_questionnaire",
                    text or "Recruiting questionnaire", full_url, page_url,
                    football_type, opportunity_level, source_official,
                )
            )
        if any(k in lower_href or k in lower_text for k in ("camp", "clinic", "showcase", "combine")):
            opp_type = "camp" if "camp" in lower_href or "camp" in lower_text else "showcase"
            opportunities.append(
                _make_opportunity(
                    organization_id, opp_type, text or opp_type.title(), full_url, page_url,
                    football_type, opportunity_level, source_official,
                )
            )
        if "contact" in lower_href and ("form" in lower_href or "contact" in lower_text):
            contacts.append(
                FootballContact(
                    contact_id=f"{organization_id}-form-{len(contacts)+1}",
                    organization_id=organization_id,
                    organization_name=organization_name,
                    organization_type=organization_type,
                    football_type=football_type,
                    opportunity_level=opportunity_level,
                    country=country,
                    state_province=state_province,
                    city=city,
                    title="Contact form",
                    role_bucket="general_contact",
                    contact_form_url=full_url,
                    source_url=page_url,
                    source_domain=domain,
                    source_official=source_official,
                    contact_allowed=True,
                    outreach_allowed=False,
                    last_verified_at=utc_now_iso(),
                    notes="Public contact form URL",
                )
            )
        if any(k in lower_text for k in ("contact us", "contact our", "get in touch")):
            if full_url not in {c.contact_form_url for c in contacts}:
                contacts.append(
                    FootballContact(
                        contact_id=f"{organization_id}-contactus-{len(contacts)+1}",
                        organization_id=organization_id,
                        organization_name=organization_name,
                        organization_type=organization_type,
                        football_type=football_type,
                        opportunity_level=opportunity_level,
                        country=country,
                        state_province=state_province,
                        city=city,
                        title="Contact us",
                        role_bucket="general_contact",
                        contact_form_url=full_url if "contact" in lower_href else "",
                        staff_profile_url=full_url if "contact" not in lower_href else "",
                        source_url=page_url,
                        source_domain=domain,
                        source_official=source_official,
                        contact_allowed=True,
                        outreach_allowed=False,
                        last_verified_at=utc_now_iso(),
                        notes="Contact us page link",
                    )
                )

    page_text = soup.get_text(" ", strip=True)
    for email in deobfuscate_email(page_text):
        key = f"email:{email.lower()}"
        if key in seen:
            continue
        seen.add(key)
        contacts.append(
            FootballContact(
                contact_id=f"{organization_id}-email-{len(contacts)+1}",
                organization_id=organization_id,
                organization_name=organization_name,
                organization_type=organization_type,
                football_type=football_type,
                opportunity_level=opportunity_level,
                country=country,
                state_province=state_province,
                city=city,
                title="Public email",
                role_bucket="general_contact",
                email=email,
                source_url=page_url,
                source_domain=domain,
                source_official=source_official,
                contact_allowed=True,
                outreach_allowed=False,
                last_verified_at=utc_now_iso(),
                notes="Parsed from public page text",
            )
        )

    for block in soup.find_all(["div", "tr", "li", "article", "section"]):
        text = block.get_text(" ", strip=True)
        if not text or len(text) > 500:
            continue
        if not is_football_relevant(text):
            continue
        title_match = _extract_title(text)
        if not title_match:
            continue
        name = _extract_name(text, title_match)
        phones = extract_phones(text)
        emails = deobfuscate_email(text)
        profile_link = block.find("a", href=True)
        profile_url = urljoin(page_url, profile_link["href"]) if profile_link else ""
        key = f"staff:{name}:{title_match}".lower()
        if key in seen or not name:
            continue
        seen.add(key)
        contacts.append(
            FootballContact(
                contact_id=f"{organization_id}-staff-{len(contacts)+1}",
                organization_id=organization_id,
                organization_name=organization_name,
                organization_type=organization_type,
                football_type=football_type,
                opportunity_level=opportunity_level,
                country=country,
                state_province=state_province,
                city=city,
                contact_name=name,
                title=title_match,
                role_bucket=infer_role_bucket(title_match),
                email=emails[0] if emails else "",
                phone=phones[0] if phones else "",
                staff_profile_url=profile_url,
                source_url=page_url,
                source_domain=domain,
                source_official=source_official,
                contact_allowed=bool(emails or profile_url),
                outreach_allowed=False,
                last_verified_at=utc_now_iso(),
                notes="Parsed from staff listing block",
            )
        )

    return contacts, opportunities


def _make_opportunity(
    org_id: str,
    opp_type: str,
    title: str,
    link: str,
    source_url: str,
    football_type: str,
    opportunity_level: str,
    source_official: bool,
) -> FootballOpportunity:
    return FootballOpportunity(
        opportunity_id=f"{org_id}-opp-{opp_type}-{abs(hash(link)) % 100000}",
        organization_id=org_id,
        opportunity_type=opp_type,
        title=title,
        football_type=football_type,
        opportunity_level=opportunity_level,
        application_url=link,
        registration_url=link if opp_type == "registration" else "",
        source_url=source_url,
        source_official=source_official,
        last_verified_at=utc_now_iso(),
        notes="Parsed from public page link",
    )


def _infer_title_from_context(anchor) -> str:
    parent = anchor.find_parent(["tr", "li", "div"])
    if parent:
        text = parent.get_text(" ", strip=True)
        title = _extract_title(text)
        if title:
            return title
    return anchor.get_text(" ", strip=True) or "Contact"


def _extract_title(text: str) -> str:
    keywords = (
        # Recruiting
        "Recruiting Coordinator", "Director of Recruiting", "Recruiting Operations",
        "Player Personnel", "Director of Player Personnel", "Football Operations",
        "Director of Football Operations",
        # Football coaching
        "Head Coach", "Assistant Coach", "Offensive Coordinator", "Defensive Coordinator",
        "Special Teams Coordinator", "Position Coach",
        "Wide Receivers Coach", "Running Backs Coach", "Quarterbacks Coach",
        "Offensive Line Coach", "Defensive Line Coach", "Linebackers Coach",
        "Defensive Backs Coach", "Safeties Coach", "Cornerbacks Coach", "Tight Ends Coach",
        # League/org
        "Commissioner", "League Director", "League Operator", "President", "Owner",
        "General Manager", "Tryout Coordinator", "Registration Director",
        "Camp Director", "Club Director", "Federation Contact",
        # High school
        "Athletic Director", "Football Head Coach", "Athletics Office",
        "School Athletics Contact",
    )
    lower = text.lower()
    for keyword in keywords:
        if keyword.lower() in lower:
            return keyword
    return ""


def _extract_name(text: str, title: str) -> str:
    cleaned = text.replace(title, "").strip()
    parts = re.split(r"\s{2,}|\|", cleaned)
    candidate = parts[0].strip() if parts else ""
    if 2 <= len(candidate.split()) <= 4 and "@" not in candidate:
        return candidate
    return ""
