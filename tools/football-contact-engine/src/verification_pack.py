"""Apply verification to contact and organization datasets."""

from __future__ import annotations

from .best_contact_path import select_best_contact_path_for_organization
from .types import FootballContact, FootballOpportunity, FootballOrganization, utc_now_iso
from .verification import verify_contact_row, verify_organization_contact_paths


def apply_verification_to_contacts(
    contacts: list[FootballContact],
    orgs: list[FootballOrganization],
    opps: list[FootballOpportunity] | None = None,
) -> list[FootballContact]:
    opps = opps or []
    org_by_id = {o.organization_id: o for o in orgs}
    verified: list[FootballContact] = []
    for contact in contacts:
        org = org_by_id.get(contact.organization_id)
        verified.append(verify_contact_row(contact, org))
    return verified


def apply_verification_to_organizations(
    orgs: list[FootballOrganization],
    contacts: list[FootballContact],
    opps: list[FootballOpportunity] | None = None,
) -> list[FootballOrganization]:
    opps = opps or []
    return [
        verify_organization_contact_paths(org, contacts, opps)
        for org in orgs
    ]


def apply_verification_to_opportunities(
    opps: list[FootballOpportunity],
) -> list[FootballOpportunity]:
    now = utc_now_iso()
    for opp in opps:
        if "fictional" in opp.notes.lower():
            opp.opportunity_current_status = "manual_review"
            opp.next_action = "Demo row only — not a real opportunity"
        elif opp.application_url or opp.registration_url:
            opp.opportunity_current_status = "likely_open"
            opp.next_action = "Confirm dates and eligibility on official page"
        else:
            opp.opportunity_current_status = "unknown"
            opp.next_action = "Review official source for current season status"
        opp.last_verified_at = opp.last_verified_at or now
        opp.recheck_after = opp.recheck_after or now
    return opps


def enrich_contact_with_best_path(
    contact: FootballContact,
    org: FootballOrganization,
    all_contacts: list[FootballContact],
    opps: list[FootballOpportunity],
) -> dict[str, str]:
    best = select_best_contact_path_for_organization(org, all_contacts, opps)
    return {
        "why_this_contact": best.get("why_this_contact", ""),
        "warnings": best.get("warnings", ""),
        "best_contact_path_type": best.get("best_contact_path_type", contact.contact_path_type),
    }
