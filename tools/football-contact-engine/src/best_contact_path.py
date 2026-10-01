"""Best available contact path resolver for organizations."""

from __future__ import annotations

from typing import Any, Optional

from .types import FootballContact, FootballOpportunity, FootballOrganization
from .verification import (
    ROLE_RELEVANCE_RANK,
    get_recheck_after,
    infer_contact_path_type,
    score_contact_relevance,
    score_contact_recency,
)

LEVEL_RULES: dict[str, dict[str, list[str]]] = {
    "college": {
        "primary": ["named_recruiting_contact", "position_coach", "recruiting_questionnaire"],
        "fallback": ["football_operations", "head_coach", "prospect_form", "staff_directory", "general_athletics"],
    },
    "high_school": {
        "primary": ["head_coach", "staff_directory"],
        "fallback": ["general_athletics", "team_contact_form"],
    },
    "youth": {
        "primary": ["league_registration", "registration_contact"],
        "fallback": ["team_contact_form", "general_athletics"],
    },
    "flag": {
        "primary": ["league_registration", "team_contact_form"],
        "fallback": ["general_athletics"],
    },
    "semi_pro": {
        "primary": ["camps_tryout_form", "football_operations", "tryout_contact"],
        "fallback": ["team_contact_form", "head_coach"],
    },
    "pro": {
        "primary": ["football_operations", "camps_tryout_form", "tryout_contact"],
        "fallback": ["team_contact_form"],
    },
    "international": {
        "primary": ["league_registration", "football_operations", "team_contact_form"],
        "fallback": ["staff_directory", "general_athletics"],
    },
}


def _level_bucket(opportunity_level: str) -> str:
    level = opportunity_level.lower()
    if level.startswith("college") or level in ("naia", "juco", "cccaa", "club_college"):
        return "college"
    if level == "high_school":
        return "high_school"
    if level.startswith("flag") or level == "youth":
        return "youth" if level == "youth" else "flag"
    if level in ("semi_pro", "indoor_arena", "adult_amateur", "developmental_pro"):
        return "semi_pro"
    if level in ("nfl", "cfl", "ufl", "pro", "professional"):
        return "pro"
    if level.startswith("international"):
        return "international"
    return "unknown"


def _rank_contact(
    contact: FootballContact,
    athlete_context: Optional[dict[str, Any]] = None,
) -> int:
    if contact.verification_status in ("stale", "do_not_use"):
        return -1
    if not contact.athlete_use_allowed and contact.verification_status != "fallback_only":
        if contact.verification_status in ("manual_review",):
            return -1
    relevance = score_contact_relevance(contact, athlete_context)
    recency = score_contact_recency(contact)
    status_bonus = {
        "verified_current": 30,
        "verified_recent": 20,
        "fallback_only": 5,
        "needs_recheck": 0,
        "manual_review": -10,
    }.get(contact.verification_status, -20)
    priority_bonus = {"primary": 15, "secondary": 8, "fallback": 0, "do_not_use": -100}.get(
        contact.contact_priority, 0
    )
    return relevance + recency // 5 + status_bonus + priority_bonus


def select_best_contact_path_for_organization(
    organization: FootballOrganization,
    contacts: list[FootballContact],
    opportunities: list[FootballOpportunity],
    athlete_context: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    org_contacts = [c for c in contacts if c.organization_id == organization.organization_id]
    bucket = _level_bucket(organization.opportunity_level)
    rules = LEVEL_RULES.get(bucket, LEVEL_RULES["college"])

    ranked: list[tuple[int, FootballContact]] = []
    for c in org_contacts:
        score = _rank_contact(c, athlete_context)
        if score >= 0:
            ranked.append((score, c))
    ranked.sort(key=lambda x: (-x[0], -ROLE_RELEVANCE_RANK.get(x[1].role_bucket, 0)))

    best: FootballContact | None = ranked[0][1] if ranked else None
    fallback: FootballContact | None = None

    if best and best.verification_status == "fallback_only":
        fallback = best
        primary_candidates = [
            c for _, c in ranked
            if c.contact_path_type in rules["primary"] and c.verification_status in ("verified_current", "verified_recent")
        ]
        if primary_candidates:
            best = primary_candidates[0]
    elif len(ranked) > 1:
        for _, c in ranked[1:]:
            if c.verification_status == "fallback_only" or c.contact_priority == "fallback":
                fallback = c
                break

    warnings: list[str] = []
    if not best:
        # Program-registry path: official athletics/football URL keeps the school
        # recommendation-eligible without inventing a coach contact.
        # Governing-body schedule/directory URLs alone do not qualify.
        official_url = (
            organization.staff_url
            or organization.recruiting_url
            or organization.football_url
            or organization.website_url
        )
        if official_url and organization.source_type == "program_registry":
            path_type = "staff_directory" if organization.staff_url else (
                "recruiting_questionnaire" if organization.recruiting_url else (
                    "general_athletics" if organization.football_url or organization.website_url else "unknown"
                )
            )
            warnings.append("needs_contact_enrichment — official program path only; verify before outreach")
            next_action = (
                "Complete official recruiting questionnaire"
                if organization.recruiting_url
                else "Open official staff directory and confirm the correct football recruiting contact"
                if organization.staff_url
                else "Review official football page"
                if organization.football_url
                else "Contact athletics administration for the correct football recruiting path"
            )
            return {
                "best_contact_id": "",
                "best_contact_path_type": path_type,
                "best_contact_label": organization.organization_name,
                "best_contact_url": official_url,
                "best_email": "",
                "best_contact_form_url": organization.contact_url or organization.recruiting_url,
                "priority": "fallback",
                "verification_status": "fallback_only",
                "why_this_contact": (
                    "Official program/athletics path from program registry — "
                    "no verified named recruiting contact yet"
                ),
                "fallback_contact_path": "",
                "warnings": "; ".join(warnings),
                "next_action": next_action,
                "recheck_after": "",
            }
        warnings.append("No verified contact path available")
        return {
            "best_contact_id": "",
            "best_contact_path_type": "unknown",
            "best_contact_label": organization.organization_name,
            "best_contact_url": organization.source_url or organization.website_url,
            "best_email": "",
            "best_contact_form_url": organization.contact_url,
            "priority": "do_not_use",
            "verification_status": "manual_review",
            "why_this_contact": "No usable contact — review organization source manually",
            "fallback_contact_path": "",
            "warnings": "; ".join(warnings),
            "next_action": "Find official football staff or registration page",
            "recheck_after": "",
        }

    if best.verification_status == "fallback_only":
        warnings.append("General athletics or staff directory is fallback-only — verify named contact first")
    if best.verification_status == "needs_recheck":
        warnings.append("Recheck needed — source may be older than 90 days")

    best_url = best.staff_profile_url or best.contact_form_url or best.source_url
    form_url = best.contact_form_url or ""
    email = best.email if best.email and best.source_url else ""

    opp = next((o for o in opportunities if o.organization_id == organization.organization_id), None)
    next_action = "Open source URL and confirm contact before outreach"
    if best.contact_path_type == "recruiting_questionnaire":
        next_action = "Complete recruiting questionnaire with athlete film and profile links"
    elif best.contact_path_type == "league_registration":
        next_action = "Register through official league page and note program contact"
    elif opp and opp.application_url:
        next_action = f"Review opportunity: {opp.title}"

    fallback_desc = ""
    if fallback and fallback.contact_id != best.contact_id:
        fallback_desc = f"{fallback.title or fallback.contact_path_type} ({fallback.source_url})"

    return {
        "best_contact_id": best.contact_id,
        "best_contact_path_type": best.contact_path_type or infer_contact_path_type(best),
        "best_contact_label": best.contact_name or best.title or organization.organization_name,
        "best_contact_url": best_url,
        "best_email": email,
        "best_contact_form_url": form_url,
        "priority": best.contact_priority,
        "verification_status": best.verification_status,
        "why_this_contact": (
            f"Best available {best.contact_path_type.replace('_', ' ')} for {bucket} pathway "
            f"({best.verification_status.replace('_', ' ')})"
        ),
        "fallback_contact_path": fallback_desc,
        "warnings": "; ".join(warnings),
        "next_action": next_action,
        "recheck_after": best.recheck_after or get_recheck_after(best),
    }
