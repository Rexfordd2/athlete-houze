"""Contact-lake merge and program→organization conversion."""

from __future__ import annotations

from ..types import FootballContact, FootballOrganization, utc_now_iso
from .identity import normalize_domain, normalize_institution_name
from .model import CONTACT_READINESS_VALUES, FootballProgram


def _name_match_key(name: str) -> str:
    return normalize_institution_name(name)


def match_contact_org_to_program(
    org: FootballOrganization,
    programs_by_name: dict[str, list[FootballProgram]],
    programs_by_domain: dict[str, list[FootballProgram]],
) -> FootballProgram | None:
    domain = normalize_domain(org.website_url or org.football_url or org.source_url)
    if domain and domain in programs_by_domain:
        level_matches = [
            p for p in programs_by_domain[domain]
            if not org.opportunity_level or p.canonical_level == org.opportunity_level
        ]
        return (level_matches or programs_by_domain[domain])[0]
    key = _name_match_key(org.organization_name)
    candidates = programs_by_name.get(key) or []
    if not candidates:
        return None
    if org.opportunity_level:
        level_hits = [p for p in candidates if p.canonical_level == org.opportunity_level]
        if level_hits:
            return level_hits[0]
    return candidates[0]


def apply_contact_enrichment(
    programs: list[FootballProgram],
    orgs: list[FootballOrganization],
    contacts: list[FootballContact],
) -> list[FootballProgram]:
    """Preserve verified contacts; never invent coach data; never delete programs."""
    by_name: dict[str, list[FootballProgram]] = {}
    by_domain: dict[str, list[FootballProgram]] = {}
    for p in programs:
        by_name.setdefault(_name_match_key(p.canonical_institution_name), []).append(p)
        for raw in (p.institution_url, p.athletics_url, p.football_program_url):
            host = normalize_domain(raw)
            if host:
                by_domain.setdefault(host, []).append(p)

    contacts_by_org: dict[str, list[FootballContact]] = {}
    for c in contacts:
        contacts_by_org.setdefault(c.organization_id, []).append(c)

    for org in orgs:
        program = match_contact_org_to_program(org, by_name, by_domain)
        if program is None:
            continue
        # URL enrichment from contact-lake org without inventing people.
        if org.website_url and not program.institution_url:
            program.institution_url = org.website_url
        if org.football_url and not program.football_program_url:
            program.football_program_url = org.football_url
        if org.staff_url and not program.football_staff_url:
            program.football_staff_url = org.staff_url
        if org.recruiting_url and not program.recruiting_questionnaire_url:
            program.recruiting_questionnaire_url = org.recruiting_url
        if org.camps_url and not program.camps_url:
            program.camps_url = org.camps_url
        if org.website_url and not program.athletics_url and "sport" not in (org.website_url or ""):
            # Prefer athletics when lake website is athletics-branded.
            if any(tok in (org.website_url or "").lower() for tok in ("athletics", "sports", ".com")):
                if not program.athletics_url:
                    program.athletics_url = org.website_url

        org_contacts = contacts_by_org.get(org.organization_id, [])
        usable = [
            c for c in org_contacts
            if c.verification_status in ("verified_current", "verified_recent")
            and c.athlete_use_allowed
            and (c.email or c.contact_form_url or c.staff_profile_url or c.source_url)
        ]
        if usable:
            program.contact_readiness = "verified_recruiting_contact"
            if program.manual_review_reason == "missing_institution_or_athletics_url":
                program.manual_review_reason = ""
        elif program.football_staff_url:
            program.contact_readiness = "verified_staff_directory"
        elif program.recruiting_questionnaire_url:
            program.contact_readiness = "verified_recruiting_questionnaire"
        elif program.football_program_url:
            program.contact_readiness = "verified_football_page"
        elif program.athletics_url or program.institution_url:
            program.contact_readiness = "verified_athletics_page"
            if program.manual_review_reason == "missing_institution_or_athletics_url":
                program.manual_review_reason = ""
        else:
            program.contact_readiness = "needs_contact_enrichment"

        if program.contact_readiness not in CONTACT_READINESS_VALUES:
            program.contact_readiness = "needs_manual_review"

    return programs


def program_to_organization(program: FootballProgram) -> FootballOrganization:
    """Map registry program into engine organization shape for recommendation."""
    from .eligibility import (
        is_draft_eligible,
        is_outreach_ready,
        is_recommendation_eligible,
        next_action_for_program,
    )

    website = program.athletics_url or program.institution_url or program.football_program_url
    org = FootballOrganization(
        organization_id=program.program_id,
        organization_name=program.public_display_name or program.canonical_institution_name,
        organization_type="college",
        football_type=program.football_type or "tackle",
        opportunity_level=program.canonical_level,
        governing_body=program.governing_body,
        league_name=program.governing_body,
        conference=program.conference,
        division=program.football_subdivision,
        country=program.country or "US",
        region="North America",
        state_province=program.state_province,
        city=program.city,
        website_url=website,
        football_url=program.football_program_url,
        staff_url=program.football_staff_url,
        recruiting_url=program.recruiting_questionnaire_url,
        camps_url=program.camps_url,
        source_url=program.primary_source_url or program.official_directory_url,
        source_type="program_registry",
        source_official=True,
        discovery_method="program_registry",
        confidence=90 if program.program_status == "active" else 50,
        last_verified_at=program.program_last_verified_at or utc_now_iso(),
        notes=(
            f"contact_readiness={program.contact_readiness}"
            f"; recommendation_eligible={'true' if is_recommendation_eligible(program) else 'false'}"
            f"; outreach_ready={'true' if is_outreach_ready(program) else 'false'}"
            f"; draft_eligible={'true' if is_draft_eligible(program) else 'false'}"
            f"; {program.notes}"
        ).strip("; "),
        coverage_status=(
            "complete_enough"
            if program.contact_readiness.startswith("verified_")
            else "needs_enrichment"
        ),
        verification_status=(
            "verified_current"
            if program.contact_readiness == "verified_recruiting_contact"
            else "fallback_only"
            if program.contact_readiness in {
                "verified_staff_directory",
                "verified_recruiting_questionnaire",
                "verified_football_page",
                "verified_athletics_page",
            }
            else "manual_review"
        ),
        best_contact_path_type=(
            "named_recruiting_contact"
            if program.contact_readiness == "verified_recruiting_contact"
            else "staff_directory"
            if program.contact_readiness == "verified_staff_directory"
            else "recruiting_questionnaire"
            if program.contact_readiness == "verified_recruiting_questionnaire"
            else "general_athletics"
        ),
        best_contact_url=(
            program.football_staff_url
            or program.recruiting_questionnaire_url
            or program.football_program_url
            or program.athletics_url
            or program.institution_url
            or program.primary_source_url
        ),
    )
    # Encode truthful next action into notes for package consumers.
    action = next_action_for_program(program)
    org.notes = f"{org.notes}; next_action={action}".strip("; ")
    return org


def remap_contacts_to_program_ids(
    programs: list[FootballProgram],
    orgs: list[FootballOrganization],
    contacts: list[FootballContact],
) -> list[FootballContact]:
    """Rewrite contact organization_id to matched program_id when possible."""
    by_name: dict[str, list[FootballProgram]] = {}
    by_domain: dict[str, list[FootballProgram]] = {}
    for p in programs:
        by_name.setdefault(_name_match_key(p.canonical_institution_name), []).append(p)
        for raw in (p.institution_url, p.athletics_url, p.football_program_url):
            host = normalize_domain(raw)
            if host:
                by_domain.setdefault(host, []).append(p)

    org_by_id = {o.organization_id: o for o in orgs}
    remapped: list[FootballContact] = []
    for contact in contacts:
        org = org_by_id.get(contact.organization_id)
        if org is None:
            remapped.append(contact)
            continue
        program = match_contact_org_to_program(org, by_name, by_domain)
        if program is None:
            remapped.append(contact)
            continue
        contact.organization_id = program.program_id
        contact.organization_name = program.public_display_name or contact.organization_name
        contact.opportunity_level = program.canonical_level or contact.opportunity_level
        remapped.append(contact)
    return remapped
