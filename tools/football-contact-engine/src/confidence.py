"""Confidence scoring for football opportunity records."""

from __future__ import annotations

from .types import FootballContact, FootballOpportunity, FootballOrganization

BLOCKED_REASONS = frozenset({
    "private_minor_data", "parent_contact", "people_search_database",
    "paid_contact_database", "access_control_bypass", "do_not_contact_signal",
})

MANUAL_REVIEW_REASONS = frozenset({
    "js_blocked", "robots_blocked", "login_required", "page_unclear",
    "social_only_source", "foreign_language_uncertain", "stale_page", "no_source_url",
})


def score_organization(org: FootballOrganization) -> int:
    if not org.source_url:
        return 0
    score = 20
    if org.source_official:
        score += 25
    if org.organization_name:
        score += 10
    if org.football_url or org.staff_url or org.contact_url:
        score += 15
    if org.opportunity_level != "unknown":
        score += 10
    if org.last_verified_at:
        score += 10
    if "football" in (org.football_url + org.staff_url + org.source_url).lower():
        score += 10
    return min(score, 100)


def score_contact(contact: FootballContact) -> int:
    if not contact.source_url:
        return 0
    if contact.manual_review_reason in BLOCKED_REASONS:
        return 0
    score = 15
    if contact.source_official:
        score += 20
    if contact.contact_form_url or contact.email:
        score += 15
    if contact.title and contact.role_bucket != "unknown":
        score += 15
    if contact.contact_name:
        score += 10
    if contact.last_verified_at:
        score += 10
    if contact.contact_allowed:
        score += 15
    return min(score, 100)


def score_opportunity(opp: FootballOpportunity) -> int:
    if not opp.source_url:
        return 0
    score = 20
    if opp.source_official:
        score += 25
    if opp.application_url or opp.registration_url:
        score += 20
    if opp.opportunity_type != "unknown":
        score += 15
    if opp.last_verified_at:
        score += 10
    if opp.title:
        score += 10
    return min(score, 100)


def classify_confidence(score: int) -> str:
    if score >= 80:
        return "high"
    if score >= 50:
        return "medium"
    if score > 0:
        return "low"
    return "blocked"


def should_manual_review(
    *,
    source_url: str = "",
    reason: str = "",
    http_blocked: bool = False,
    login_required: bool = False,
) -> tuple[bool, str]:
    if not source_url:
        return True, "no_source_url"
    if login_required:
        return True, "login_required"
    if http_blocked:
        return True, "robots_blocked"
    if reason:
        return True, reason
    return False, ""
