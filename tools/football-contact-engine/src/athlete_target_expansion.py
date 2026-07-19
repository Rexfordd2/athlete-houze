"""RC-8: Layered athlete target expansion across geography, level, and pathway type."""

from __future__ import annotations

from typing import Any

from .athlete_board import LEVEL_MATCH, _parse_levels, _score_org_for_athlete
from .types import FootballContact, FootballOrganization

EXPANSION_TIERS = (
    "exact_match",
    "nearby_fit",
    "adjacent_level",
    "national_fit",
    "pathway_alternative",
    "fallback_research",
)

US_NEIGHBORS: dict[str, set[str]] = {
    "AL": {"MS", "TN", "GA", "FL"},
    "AK": set(),
    "AZ": {"CA", "NV", "UT", "NM"},
    "AR": {"MO", "TN", "MS", "LA", "TX", "OK"},
    "CA": {"OR", "NV", "AZ"},
    "CO": {"WY", "NE", "KS", "OK", "NM", "UT"},
    "CT": {"NY", "MA", "RI"},
    "DE": {"MD", "PA", "NJ"},
    "FL": {"GA", "AL"},
    "GA": {"FL", "AL", "TN", "NC", "SC"},
    "HI": set(),
    "ID": {"MT", "WY", "UT", "NV", "OR", "WA"},
    "IL": {"WI", "IN", "KY", "MO", "IA"},
    "IN": {"MI", "OH", "KY", "IL"},
    "IA": {"MN", "WI", "IL", "MO", "NE", "SD"},
    "KS": {"NE", "MO", "OK", "CO"},
    "KY": {"IL", "IN", "OH", "WV", "VA", "TN", "MO"},
    "LA": {"TX", "AR", "MS"},
    "ME": {"NH"},
    "MD": {"PA", "DE", "VA", "WV"},
    "MA": {"NH", "RI", "CT", "NY", "VT"},
    "MI": {"WI", "IN", "OH"},
    "MN": {"WI", "IA", "SD", "ND"},
    "MS": {"TN", "AL", "LA", "AR"},
    "MO": {"IA", "IL", "KY", "TN", "AR", "OK", "KS", "NE"},
    "MT": {"ND", "SD", "WY", "ID"},
    "NE": {"SD", "IA", "MO", "KS", "CO", "WY"},
    "NV": {"OR", "ID", "UT", "AZ", "CA"},
    "NH": {"ME", "MA", "VT"},
    "NJ": {"NY", "PA", "DE"},
    "NM": {"CO", "OK", "TX", "AZ", "UT"},
    "NY": {"VT", "MA", "CT", "NJ", "PA"},
    "NC": {"VA", "TN", "GA", "SC"},
    "ND": {"MN", "SD", "MT"},
    "OH": {"MI", "PA", "WV", "KY", "IN"},
    "OK": {"KS", "MO", "AR", "TX", "NM", "CO"},
    "OR": {"WA", "ID", "NV", "CA"},
    "PA": {"NY", "NJ", "DE", "MD", "WV", "OH"},
    "RI": {"MA", "CT"},
    "SC": {"NC", "GA"},
    "SD": {"ND", "MN", "IA", "NE", "WY", "MT"},
    "TN": {"KY", "VA", "NC", "GA", "AL", "MS", "AR", "MO"},
    "TX": {"OK", "AR", "LA", "NM"},
    "UT": {"ID", "WY", "CO", "NM", "AZ", "NV"},
    "VT": {"NY", "NH", "MA"},
    "VA": {"MD", "WV", "KY", "TN", "NC"},
    "WA": {"ID", "OR"},
    "WV": {"OH", "PA", "MD", "VA", "KY"},
    "WI": {"MI", "MN", "IA", "IL"},
    "WY": {"MT", "SD", "NE", "CO", "UT", "ID"},
    "DC": {"MD", "VA"},
}

REGION_STATES: dict[str, set[str]] = {
    "SOUTH": {"TX", "LA", "AR", "OK", "MS", "AL", "TN", "KY", "GA", "FL", "SC", "NC", "VA", "WV", "MD", "DC"},
    "SOUTHWEST": {"TX", "OK", "NM", "AZ"},
    "MIDWEST": {"OH", "IN", "IL", "MI", "WI", "MN", "IA", "MO", "ND", "SD", "NE", "KS"},
    "NORTHEAST": {"ME", "NH", "VT", "MA", "RI", "CT", "NY", "NJ", "PA", "DE", "MD", "DC"},
    "WEST": {"WA", "OR", "CA", "NV", "ID", "UT", "AZ", "CO", "MT", "WY", "NM", "AK", "HI"},
    "SOUTHEAST": {"FL", "GA", "SC", "NC", "AL", "MS", "TN", "KY", "LA", "AR"},
}

ADJACENT_LEVELS: dict[str, set[str]] = {
    "high_school": {"juco", "cccaa", "naia", "college_d3", "college_d2", "college_fcs", "college_fbs", "youth"},
    "youth": {"high_school", "flag_youth", "flag_adult"},
    "juco": {"high_school", "cccaa", "naia", "college_d2", "college_d3", "college_fcs"},
    "cccaa": {"juco", "naia", "college_d2", "college_d3"},
    "naia": {"juco", "cccaa", "college_d2", "college_d3", "college_fcs"},
    "college_d3": {"naia", "juco", "college_d2", "college_fcs"},
    "college_d2": {"naia", "college_d3", "college_fcs", "college_fbs"},
    "college_fcs": {"college_d2", "college_fbs", "naia", "juco"},
    "college_fbs": {"college_fcs", "college_d2"},
    "college": {"juco", "naia", "college_d2", "college_d3", "college_fcs", "college_fbs"},
    "semi_pro": {"college_d2", "college_fcs", "college_fbs", "adult_amateur", "developmental_pro"},
    "flag_youth": {"flag_adult", "flag_elite", "youth", "high_school"},
    "flag_adult": {"flag_elite", "semi_pro", "adult_amateur"},
    "international_federation": {"international_club", "international_league", "college_d2", "naia"},
    "international_club": {"international_league", "international_federation"},
}

ALTERNATIVE_LEVELS = frozenset({
    "juco", "cccaa", "naia", "college_d3", "college_d2", "club_college",
    "semi_pro", "adult_amateur", "developmental_pro", "indoor_arena",
    "flag_youth", "flag_adult", "flag_elite",
    "international_federation", "international_club", "international_league",
})


def _parse_states_regions(raw: str) -> tuple[set[str], set[str]]:
    states: set[str] = set()
    regions: set[str] = set()
    for part in raw.replace(";", ",").split(","):
        token = part.strip().upper()
        if not token:
            continue
        if token in REGION_STATES:
            regions.add(token)
            states.update(REGION_STATES[token])
        elif len(token) == 2:
            states.add(token)
        else:
            regions.add(token)
    return states, regions


def _nearby_states(states: set[str], regions: set[str]) -> set[str]:
    nearby = set(states)
    for state in states:
        nearby.update(US_NEIGHBORS.get(state, set()))
    for region in regions:
        nearby.update(REGION_STATES.get(region, set()))
    return nearby


def _desired_level_set(athlete: dict[str, str]) -> set[str]:
    return _parse_levels(athlete.get("desired_levels", ""))


def _football_type_match(org: FootballOrganization, athlete: dict[str, str]) -> bool:
    ftype = athlete.get("football_type", "").lower()
    if not ftype:
        return True
    return org.football_type in (ftype, "both", "")


def _classify_expansion_tier(
    org: FootballOrganization,
    athlete: dict[str, str],
    *,
    is_fallback: bool,
) -> tuple[str, str, str, str]:
    """Return (tier, fit_reason, pathway_type, risk_warning)."""
    desired = _desired_level_set(athlete)
    states, regions = _parse_states_regions(athlete.get("states_regions", ""))
    nearby = _nearby_states(states, regions)
    country = athlete.get("country_preference", "US").upper()
    org_state = org.state_province.upper()
    org_level = org.opportunity_level.lower()
    current_level = athlete.get("current_level", "").lower()

    if is_fallback:
        return (
            "fallback_research",
            "Fallback-only public contact path — verify carefully before outreach",
            org.football_type or "unknown",
            "Not an ideal fit — general pathway only; confirm role and eligibility manually",
        )

    level_match = bool(desired and org.opportunity_level in desired)
    state_match = bool(states and org_state in states)
    nearby_match = bool(nearby and org_state in nearby and not state_match)
    region_match = bool(regions and org_state in nearby and not state_match)
    country_match = org.country.upper() in (country, "US", "") or country == org.country.upper()
    ftype_match = _football_type_match(org, athlete)

    adjacent_targets: set[str] = set()
    for lvl in desired:
        adjacent_targets.update(ADJACENT_LEVELS.get(lvl, set()))
        adjacent_targets.update(LEVEL_MATCH.get(lvl, set()))
    adjacent_match = org_level in adjacent_targets and not level_match

    alt_match = org_level in ALTERNATIVE_LEVELS and not level_match and not adjacent_match

    if level_match and (state_match or not states) and ftype_match and country_match:
        reason = "Exact level, region, and football type match"
        if state_match:
            reason = f"Exact match — {org.opportunity_level} in desired level and {org_state}"
        return ("exact_match", reason, org.football_type or "tackle", "")

    if level_match and (nearby_match or region_match) and ftype_match:
        return (
            "nearby_fit",
            f"Same desired level ({org.opportunity_level}) in neighboring state/region ({org_state})",
            org.football_type or "tackle",
            "Geography stretch — confirm travel/logistics fit",
        )

    if adjacent_match and (state_match or nearby_match or not states) and ftype_match:
        return (
            "adjacent_level",
            f"Adjacent level pathway ({org.opportunity_level}) near athlete region",
            org.football_type or "tackle",
            "Level stretch — confirm eligibility and grad-year fit",
        )

    if level_match and ftype_match and country_match and states and not nearby_match:
        return (
            "national_fit",
            f"Desired level ({org.opportunity_level}) outside home region — national option",
            org.football_type or "tackle",
            "Remote pathway — research fit and logistics",
        )

    if alt_match and _alternative_eligible(current_level, org_level, athlete):
        return (
            "pathway_alternative",
            f"Alternative pathway ({org.opportunity_level}) when exact filters are narrow",
            org.football_type or "unknown",
            "Alternative route — confirm age, eligibility, and intent before outreach",
        )

    if ftype_match and country_match:
        return (
            "national_fit",
            f"Expanded national search — {org.opportunity_level} / {org.football_type}",
            org.football_type or "unknown",
            "Broader fit — verify before prioritizing",
        )

    return (
        "fallback_research",
        "Low-confidence geographic/level fit — included only with fallbacks enabled",
        org.football_type or "unknown",
        "Verify carefully — may be outside primary athlete filters",
    )


def _alternative_eligible(current_level: str, org_level: str, athlete: dict[str, str]) -> bool:
    grad_year = athlete.get("grad_year", "")
    try:
        gy = int(grad_year)
    except (TypeError, ValueError):
        gy = 0
    if org_level.startswith("international"):
        return True
    if org_level.startswith("flag"):
        return True
    if org_level in ("semi_pro", "adult_amateur", "developmental_pro", "indoor_arena"):
        return current_level in ("college", "college_fbs", "college_fcs", "semi_pro") or gy >= 2024
    if org_level in ("juco", "cccaa", "naia", "college_d3", "college_d2"):
        return current_level in ("high_school", "juco", "college") or gy >= 2025
    return False


def rank_orgs_for_expansion(
    orgs: list[FootballOrganization],
    athlete: dict[str, str],
    contacts: list[FootballContact],
) -> list[tuple[int, str, FootballOrganization]]:
    """Score and tier-sort organizations for layered target expansion."""
    scored: list[tuple[int, str, FootballOrganization]] = []
    for org in orgs:
        base = _score_org_for_athlete(org, athlete, contacts)
        org_contacts = [c for c in contacts if c.organization_id == org.organization_id]
        is_fallback = all(
            c.verification_status == "fallback_only" or c.contact_priority == "fallback"
            for c in org_contacts if c.athlete_use_allowed
        ) if org_contacts else False
        tier, _, _, _ = _classify_expansion_tier(org, athlete, is_fallback=is_fallback)
        tier_bonus = (len(EXPANSION_TIERS) - EXPANSION_TIERS.index(tier)) * 100
        scored.append((base + tier_bonus, tier, org))
    scored.sort(key=lambda x: (-x[0], x[2].organization_name.lower()))
    return scored


def build_expansion_metadata(
    org: FootballOrganization,
    athlete: dict[str, str],
    *,
    is_fallback: bool,
    best_contact: dict[str, Any],
) -> dict[str, str]:
    tier, fit_reason, pathway_type, risk_warning = _classify_expansion_tier(
        org, athlete, is_fallback=is_fallback,
    )
    why = best_contact.get("why_this_contact", "")
    if is_fallback and "fallback" not in why.lower():
        why = (why + " · Fallback-only path").strip(" ·")

    return {
        "expansion_tier": tier,
        "fit_reason": fit_reason,
        "pathway_type": pathway_type,
        "why_recommended": why or fit_reason,
        "risk_warning": risk_warning,
        "next_action": best_contact.get("next_action", "Verify official source URL before outreach"),
    }


def summarize_expansion_tiers(target_rows: list[dict[str, str]]) -> dict[str, int]:
    counts: dict[str, int] = {t: 0 for t in EXPANSION_TIERS}
    for row in target_rows:
        tier = row.get("expansion_tier", "")
        if tier in counts:
            counts[tier] += 1
    return counts
