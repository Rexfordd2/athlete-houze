"""Recommendation eligibility vs outreach readiness vs draft eligibility."""

from __future__ import annotations

from .model import FootballProgram


OUTREACH_READY_STATES = frozenset({
    "verified_recruiting_contact",
    "verified_recruiting_questionnaire",
    "verified_staff_directory",
})

DRAFT_ELIGIBLE_STATES = frozenset({
    "verified_recruiting_contact",
    "verified_recruiting_questionnaire",
    "verified_staff_directory",
})


def has_official_program_path(program: FootballProgram) -> bool:
    return bool(program.institution_url or program.athletics_url or program.football_program_url)


def is_recommendation_eligible(program: FootballProgram) -> bool:
    """School may appear in Best when exact-level + official path (no named contact required)."""
    if program.program_status != "active":
        return False
    if (program.football_type or "tackle") not in {"tackle", "both", ""}:
        return False
    if not has_official_program_path(program):
        return False
    if program.contact_readiness == "do_not_use":
        return False
    return True


def is_outreach_ready(program: FootballProgram) -> bool:
    """Actionable recruiting pathway — not a bare athletics homepage."""
    if not is_recommendation_eligible(program):
        return False
    if program.contact_readiness in OUTREACH_READY_STATES:
        return True
    return False


def is_draft_eligible(program: FootballProgram) -> bool:
    """Personalized drafts require an actionable verified recruiting pathway."""
    return is_outreach_ready(program) and program.contact_readiness in DRAFT_ELIGIBLE_STATES


def next_action_for_program(program: FootballProgram) -> str:
    if program.contact_readiness == "verified_recruiting_contact":
        return "Open verified recruiting contact and personalize draft before sending"
    if program.contact_readiness == "verified_recruiting_questionnaire":
        return "Complete official recruiting questionnaire"
    if program.contact_readiness == "verified_staff_directory":
        return "Open official staff directory and confirm the correct football recruiting contact"
    if program.football_program_url:
        return "Review official football page"
    if program.football_staff_url:
        return "Open official staff directory"
    if program.athletics_url:
        return "Contact athletics administration for the correct football recruiting path"
    if program.institution_url:
        return "Await contact enrichment — locate official athletics or football recruiting path"
    return "Await contact enrichment"


def org_has_official_program_path(org) -> bool:
    return bool(org.website_url or org.football_url or org.staff_url or org.recruiting_url)


def org_is_outreach_ready(org, *, contact_readiness: str = "") -> bool:
    readiness = contact_readiness or _readiness_from_org_notes(org)
    if readiness in OUTREACH_READY_STATES:
        return True
    if org.staff_url or org.recruiting_url:
        return True
    return False


def org_is_draft_eligible(org, *, contact_readiness: str = "", has_verified_named_contact: bool = False) -> bool:
    if has_verified_named_contact:
        return True
    readiness = contact_readiness or _readiness_from_org_notes(org)
    return readiness in DRAFT_ELIGIBLE_STATES and bool(org.staff_url or org.recruiting_url or has_verified_named_contact)


def _readiness_from_org_notes(org) -> str:
    notes = getattr(org, "notes", "") or ""
    for token in (
        "verified_recruiting_contact",
        "verified_recruiting_questionnaire",
        "verified_staff_directory",
        "verified_football_page",
        "verified_athletics_page",
        "needs_contact_enrichment",
        "needs_manual_review",
        "do_not_use",
    ):
        if f"contact_readiness={token}" in notes or token == notes:
            return token
    return ""


def outreach_draft_decision(target: dict) -> str:
    """Return ``export`` or a skip reason.

    A verified recruiting contact can produce a copy-only draft. A fallback
    path, a missing contact, or a source-reported program cannot. This does
    not create a contact or send a message.
    """
    status = (target.get("verification_status") or "").lower()
    path_type = (target.get("best_contact_path_type") or "").lower()
    warnings = (target.get("warnings") or "").lower()
    catalog_verification = (target.get("catalog_verification") or "").lower()
    if catalog_verification == "source_reported":
        return "source_reported_unverified"
    if "needs_contact_enrichment" in warnings:
        return "needs_contact_enrichment"
    if (
        status == "fallback_only"
        and path_type in {"general_athletics", "unknown", "staff_directory"}
        and not target.get("best_contact_id")
        and path_type != "recruiting_questionnaire"
        and not target.get("best_email")
    ):
        return "fallback_without_verified_contact"
    if status == "fallback_only" and path_type == "general_athletics":
        return "general_athletics_fallback"
    if not target.get("best_contact_id") and status not in {"verified_current", "verified_recent"}:
        if path_type != "recruiting_questionnaire":
            return "missing_verified_contact"
    return "export"


def draft_safe_next_action_from_org(org) -> str:
    if org.recruiting_url:
        return "Complete official recruiting questionnaire"
    if org.staff_url:
        return "Open official staff directory and confirm the correct football recruiting contact"
    if org.football_url:
        return "Review official football page"
    if org.website_url:
        return "Contact athletics administration for the correct football recruiting path"
    return "Await contact enrichment"
