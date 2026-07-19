"""Verification scoring for Football Contact Verification Engine."""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from .types import (
    FootballContact,
    FootballOpportunity,
    FootballOrganization,
    utc_now_iso,
)

VERIFICATION_STATUSES = frozenset({
    "verified_current",
    "verified_recent",
    "needs_recheck",
    "stale",
    "fallback_only",
    "manual_review",
    "do_not_use",
})

CONTACT_PRIORITIES = frozenset({"primary", "secondary", "fallback", "do_not_use"})

CONTACT_PATH_TYPES = frozenset({
    "named_recruiting_contact",
    "recruiting_coordinator",
    "position_coach",
    "head_coach",
    "football_operations",
    "player_personnel",
    "general_manager",
    "owner",
    "athletic_director",
    "admissions_athletics",
    "recruiting_questionnaire",
    "prospect_form",
    "camps_tryout_form",
    "staff_directory",
    "football_staff_directory",
    "general_athletics",
    "school_athletics",
    "league_operator",
    "league_commissioner",
    "team_contact_form",
    "tryout_registration",
    "adult_league_registration",
    "flag_league_registration",
    "youth_league_registration",
    "league_registration",
    "federation_contact",
    "national_team_contact",
    "club_team_contact",
    "tournament_contact",
    "showcase_contact",
    "facility_contact",
    "official_social_contact",
    "unknown",
})

PATH_TYPE_RANK = {
    "named_recruiting_contact": 100,
    "recruiting_coordinator": 98,
    "position_coach": 90,
    "player_personnel": 88,
    "football_operations": 85,
    "head_coach": 80,
    "recruiting_questionnaire": 78,
    "prospect_form": 76,
    "camps_tryout_form": 75,
    "tryout_registration": 74,
    "showcase_contact": 72,
    "staff_directory": 55,
    "football_staff_directory": 58,
    "team_contact_form": 50,
    "league_operator": 48,
    "league_commissioner": 47,
    "general_manager": 45,
    "athletic_director": 42,
    "admissions_athletics": 38,
    "general_athletics": 30,
    "school_athletics": 28,
    "league_registration": 25,
    "adult_league_registration": 24,
    "flag_league_registration": 23,
    "youth_league_registration": 22,
    "federation_contact": 40,
    "national_team_contact": 38,
    "club_team_contact": 35,
    "tournament_contact": 33,
    "facility_contact": 20,
    "official_social_contact": 15,
    "owner": 10,
    "unknown": 5,
}

COVERAGE_STATUSES = frozenset({"complete_enough", "partial", "weak", "blocked", "manual_review"})

OPPORTUNITY_CURRENT_STATUSES = frozenset({
    "open", "likely_open", "seasonal", "unknown", "closed", "stale", "manual_review",
})

STALE_PAGE_MARKERS = (
    "former", "archived", "alumni", "past season", "previous season",
    "staff changed", "no longer", "retired",
)

BLOCKED_REASONS = frozenset({
    "private_minor_data", "parent_contact", "people_search_database",
    "paid_contact_database", "access_control_bypass", "do_not_contact_signal",
})

ROLE_RELEVANCE_RANK = {
    "recruiting": 100,
    "position_coach": 90,
    "player_personnel": 85,
    "head_coach": 80,
    "tryout_contact": 75,
    "registration_contact": 70,
    "camp_director": 65,
    "general_manager": 60,
    "athletic_director": 55,
    "league_operator": 50,
    "general_contact": 30,
    "media": 10,
    "owner": 10,
    "unknown": 5,
}

PATH_TYPE_FROM_ROLE = {
    "recruiting": "recruiting_coordinator",
    "position_coach": "position_coach",
    "player_personnel": "player_personnel",
    "head_coach": "head_coach",
    "tryout_contact": "tryout_registration",
    "registration_contact": "league_registration",
    "camp_director": "camps_tryout_form",
    "general_manager": "general_manager",
    "athletic_director": "athletic_director",
    "league_operator": "league_operator",
    "owner": "owner",
    "general_contact": "staff_directory",
}


def _parse_iso(ts: str) -> Optional[datetime]:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


def _days_since(ts: str) -> Optional[int]:
    dt = _parse_iso(ts)
    if not dt:
        return None
    return (datetime.now(timezone.utc) - dt).days


def infer_contact_path_type(contact: FootballContact) -> str:
    if contact.contact_form_url and "recruit" in (contact.contact_form_url + contact.source_url).lower():
        return "recruiting_questionnaire"
    if contact.contact_form_url:
        return "team_contact_form"
    if "questionnaire" in contact.title.lower() or "recruit" in contact.title.lower():
        return "recruiting_questionnaire"
    if "registration" in contact.title.lower() or contact.role_bucket == "registration_contact":
        return "league_registration"
    if "staff directory" in contact.title.lower() or contact.role_bucket == "general_contact":
        if contact.staff_profile_url:
            return "staff_directory"
        return "staff_directory"
    return PATH_TYPE_FROM_ROLE.get(contact.role_bucket, "unknown")


def infer_contact_priority(contact: FootballContact, path_type: str) -> str:
    if contact.verification_status == "do_not_use":
        return "do_not_use"
    if path_type in ("general_athletics", "staff_directory") and contact.role_bucket == "general_contact":
        return "fallback"
    rank = ROLE_RELEVANCE_RANK.get(contact.role_bucket, 5)
    if rank >= 80:
        return "primary"
    if rank >= 50:
        return "secondary"
    return "fallback"


def score_contact_recency(contact: FootballContact) -> int:
    days = _days_since(contact.last_seen_at or contact.last_verified_at)
    if days is None:
        return 0
    if days <= 30:
        return 100
    if days <= 90:
        return 70
    if days <= 180:
        return 40
    return 10


def score_contact_relevance(
    contact: FootballContact,
    athlete_context: Optional[dict[str, Any]] = None,
) -> int:
    base = ROLE_RELEVANCE_RANK.get(contact.role_bucket, 5)
    path_type = infer_contact_path_type(contact)
    if path_type == "general_athletics":
        base = min(base, 30)
    if path_type == "staff_directory" and contact.role_bucket == "general_contact":
        base = min(base, 35)

    if athlete_context and contact.role_bucket == "position_coach":
        position = (athlete_context.get("position") or "").lower()
        title = contact.title.lower()
        if position and position in title:
            base += 15

    if contact.source_official:
        base += 10
    if contact.email and contact.source_url:
        base += 5
    if contact.contact_form_url:
        base += 5
    return min(base, 100)


def get_recheck_after(contact: FootballContact) -> str:
    status = contact.verification_status
    now = datetime.now(timezone.utc)
    if status == "verified_current":
        delta = timedelta(days=30)
    elif status == "verified_recent":
        delta = timedelta(days=60)
    elif status == "needs_recheck":
        delta = timedelta(days=14)
    elif status == "fallback_only":
        delta = timedelta(days=45)
    elif status == "manual_review":
        delta = timedelta(days=7)
    else:
        delta = timedelta(days=90)
    return (now + delta).strftime("%Y-%m-%dT%H:%M:%SZ")


def is_contact_stale(contact: FootballContact, source_snapshot: Optional[dict[str, Any]] = None) -> tuple[bool, str]:
    if contact.manual_review_reason in BLOCKED_REASONS:
        return True, f"blocked:{contact.manual_review_reason}"
    if not contact.source_url:
        return True, "no_source_url"
    if contact.verification_status == "do_not_use":
        return True, "do_not_use"
    if source_snapshot:
        if source_snapshot.get("error_type"):
            return True, source_snapshot["error_type"]
        status = int(source_snapshot.get("http_status") or 0)
        if status >= 400:
            return True, f"http_{status}"
        text = (source_snapshot.get("text_excerpt") or "").lower()
        for marker in STALE_PAGE_MARKERS:
            if marker in text:
                return True, f"page_marker:{marker}"
        if contact.contact_name:
            names = source_snapshot.get("names_found") or []
            if names and contact.contact_name.lower() not in " ".join(names).lower():
                if contact.contact_name.lower() not in text:
                    return True, "contact_name_not_on_page"
        if contact.email:
            emails = source_snapshot.get("emails_found") or []
            if emails and contact.email.lower() not in [e.lower() for e in emails]:
                if contact.email.lower() not in text:
                    return True, "email_not_on_page"
    days = _days_since(contact.last_seen_at or contact.last_verified_at)
    if days is not None and days > 180 and contact.verification_status not in ("verified_current", "verified_recent"):
        return True, "older_than_180_days"
    return False, ""


def get_athlete_use_status(contact: FootballContact) -> bool:
    if contact.contact_allowed is False:
        return False
    if not contact.source_url:
        return False
    if contact.verification_status in ("stale", "do_not_use", "manual_review"):
        return False
    if "fictional" in contact.notes.lower() or "sample" in contact.organization_name.lower():
        return False
    if contact.manual_review_reason in BLOCKED_REASONS:
        return False
    return contact.verification_status in ("verified_current", "verified_recent", "fallback_only", "needs_recheck")


def _is_fictional(contact: FootballContact) -> bool:
    return (
        "fictional" in contact.notes.lower()
        or "sample" in contact.organization_name.lower()
        or contact.contact_id.endswith("-demo")
    )


def verify_contact_row(
    contact: FootballContact,
    organization: Optional[FootballOrganization] = None,
    source_snapshot: Optional[dict[str, Any]] = None,
    athlete_context: Optional[dict[str, Any]] = None,
) -> FootballContact:
    now = utc_now_iso()
    if not contact.first_seen_at:
        contact.first_seen_at = contact.last_verified_at or now
    contact.last_seen_at = contact.last_seen_at or contact.last_verified_at or now
    contact.contact_path_type = infer_contact_path_type(contact)

    if _is_fictional(contact):
        contact.verification_status = "do_not_use"
        contact.contact_priority = "do_not_use"
        contact.athlete_use_allowed = False
        contact.contact_allowed = False
        contact.stale_reason = "fictional_sample"
        contact.verification_notes = "Fictional demo row — not for athlete use"
        contact.recheck_after = get_recheck_after(contact)
        return contact

    if contact.manual_review_reason in BLOCKED_REASONS:
        contact.verification_status = "do_not_use"
        contact.contact_priority = "do_not_use"
        contact.athlete_use_allowed = False
        contact.stale_reason = contact.manual_review_reason
        contact.verification_notes = f"Blocked: {contact.manual_review_reason}"
        contact.recheck_after = get_recheck_after(contact)
        return contact

    if not contact.source_url:
        contact.verification_status = "do_not_use"
        contact.contact_priority = "do_not_use"
        contact.athlete_use_allowed = False
        contact.stale_reason = "no_source_url"
        contact.verification_notes = "No official source URL"
        contact.recheck_after = get_recheck_after(contact)
        return contact

    stale, stale_reason = is_contact_stale(contact, source_snapshot)
    if stale and stale_reason.startswith(("http_", "contact_name", "email_not", "page_marker", "robots", "network")):
        contact.verification_status = "stale"
        contact.stale_reason = stale_reason
        contact.athlete_use_allowed = False
        contact.verification_notes = f"Stale: {stale_reason}"
        contact.contact_priority = "do_not_use"
        contact.recheck_after = get_recheck_after(contact)
        return contact

    if source_snapshot and source_snapshot.get("error_type") in ("js_render_not_available_locally", "page_unclear"):
        contact.verification_status = "manual_review"
        contact.contact_priority = "secondary"
        contact.athlete_use_allowed = False
        contact.verification_notes = source_snapshot.get("error_message") or "Needs manual review"
        contact.recheck_after = get_recheck_after(contact)
        return contact

    if contact.role_bucket == "general_contact" or contact.contact_path_type in ("staff_directory", "general_athletics"):
        if "athletic" in contact.title.lower() or contact.role_bucket == "athletic_director":
            contact.contact_path_type = "general_athletics"
        contact.verification_status = "fallback_only"
        contact.contact_priority = "fallback"
        contact.verification_notes = "General pathway — use only if no named football contact exists"
    elif contact.source_official:
        recency = score_contact_recency(contact)
        if recency >= 100:
            contact.verification_status = "verified_current"
        elif recency >= 70:
            contact.verification_status = "verified_recent"
        else:
            contact.verification_status = "needs_recheck"
        contact.contact_priority = infer_contact_priority(contact, contact.contact_path_type)
        contact.verification_notes = explain_contact_verification(contact)
    else:
        contact.verification_status = "manual_review"
        contact.contact_priority = "secondary"
        contact.verification_notes = "Non-official source — verify before use"

    contact.athlete_use_allowed = get_athlete_use_status(contact)
    contact.recheck_after = get_recheck_after(contact)
    return contact


def explain_contact_verification(contact: FootballContact) -> str:
    parts = [
        f"Path: {contact.contact_path_type.replace('_', ' ')}",
        f"Status: {contact.verification_status.replace('_', ' ')}",
        f"Priority: {contact.contact_priority}",
    ]
    if contact.role_bucket != "unknown":
        parts.append(f"Role: {contact.role_bucket.replace('_', ' ')}")
    days = _days_since(contact.last_seen_at or contact.last_verified_at)
    if days is not None:
        parts.append(f"Last seen {days}d ago")
    if contact.verification_status == "fallback_only":
        parts.append("Fallback only — prefer named recruiting contact")
    return " · ".join(parts)


def select_best_contact_path(
    organization: FootballOrganization,
    contacts: list[FootballContact],
    opportunities: list[FootballOpportunity],
    athlete_context: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    from .best_contact_path import select_best_contact_path_for_organization
    return select_best_contact_path_for_organization(organization, contacts, opportunities, athlete_context)


def verify_organization_contact_paths(
    organization: FootballOrganization,
    contacts: list[FootballContact],
    opportunities: list[FootballOpportunity],
    athlete_context: Optional[dict[str, Any]] = None,
) -> FootballOrganization:
    org_contacts = [c for c in contacts if c.organization_id == organization.organization_id]
    for c in org_contacts:
        verify_contact_row(c, organization, athlete_context=athlete_context)

    best = select_best_contact_path(organization, org_contacts, opportunities, athlete_context)
    organization.best_contact_id = best.get("best_contact_id", "")
    organization.best_contact_path_type = best.get("best_contact_path_type", "")
    organization.best_contact_url = best.get("best_contact_url", "")
    organization.verification_status = best.get("verification_status", "manual_review")
    organization.last_verified_at = utc_now_iso()
    organization.recheck_after = best.get("recheck_after", "")

    usable = [c for c in org_contacts if c.athlete_use_allowed]
    if not org_contacts:
        organization.coverage_status = "blocked"
    elif not usable:
        organization.coverage_status = "weak"
    elif best.get("verification_status") in ("verified_current", "verified_recent"):
        organization.coverage_status = "complete_enough"
    elif best.get("verification_status") == "fallback_only":
        organization.coverage_status = "partial"
    else:
        organization.coverage_status = "manual_review"
    return organization


def page_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()[:16]
