"""RC-8: Layered athlete target expansion with hard pathway-intent constraints."""

from __future__ import annotations

from typing import Any

from .athlete_board import _score_org_for_athlete, score_org_breakdown
from .athlete_level_taxonomy import (
    PATHWAY_UNKNOWN,
    AthleteIntent,
    derive_athlete_intent,
    family_for_level,
    level_match_type,
    normalize_opportunity_level,
    org_eligible_for_slot,
)
from .types import FootballContact, FootballOrganization

EXPANSION_TIERS = (
    "exact_match",
    "nearby_fit",
    "adjacent_level",
    "national_fit",
    "pathway_alternative",
    "fallback_research",
)

# Best 25 may only use these tiers (never pathway_alternative / unconstrained national).
BEST25_TIERS = frozenset({
    "exact_match",
    "nearby_fit",
    "adjacent_level",
    "national_fit",
})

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


def _football_type_match(org: FootballOrganization, athlete: dict[str, str]) -> bool:
    ftype = athlete.get("football_type", "").lower()
    if not ftype:
        return True
    return org.football_type in (ftype, "both", "")


def _alternative_eligible(org_level: str, intent: AthleteIntent) -> bool:
    """Pathway alternatives require explicit family opt-in — never grad-year inference."""
    fam = family_for_level(org_level)
    if fam == PATHWAY_UNKNOWN:
        return False
    if fam not in intent.families:
        return False
    # Same-family expansion beyond Top 25 neighbors (additional-only).
    return org_level in intent.additional_levels and org_level not in intent.top25_levels


def _classify_expansion_tier(
    org: FootballOrganization,
    athlete: dict[str, str],
    *,
    is_fallback: bool,
    intent: AthleteIntent | None = None,
) -> tuple[str, str, str, str]:
    """Return (tier, fit_reason, pathway_type, risk_warning).

    Contact fallback status does not change pathway tier — only warnings.
    """
    intent = intent or derive_athlete_intent(athlete)
    states, regions = _parse_states_regions(athlete.get("states_regions", ""))
    nearby = _nearby_states(states, regions)
    country = athlete.get("country_preference", "US").upper()
    org_state = org.state_province.upper()
    org_level = normalize_opportunity_level(org.opportunity_level)

    if intent.empty_desired or org_level == "unknown":
        return (
            "fallback_research",
            "Level intent missing or organization level unknown — excluded from primary ranking",
            org.football_type or "unknown",
            "Manual review — do not prioritize without confirming pathway fit",
        )

    match = level_match_type(org.opportunity_level, intent)
    state_match = bool(states and org_state in states)
    nearby_match = bool(nearby and org_state in nearby and not state_match)
    region_match = bool(regions and org_state in nearby and not state_match)
    country_match = org.country.upper() in (country, "US", "") or country == org.country.upper()
    ftype_match = _football_type_match(org, athlete)

    exact = match == "exact"
    adjacent = match == "adjacent_same_family"

    if exact and (state_match or not states) and ftype_match and country_match:
        reason = "Exact level, region, and football type match"
        if state_match:
            reason = f"Exact match — {org_level} in desired level and {org_state}"
        return ("exact_match", reason, org.football_type or "tackle", "")

    if exact and (nearby_match or region_match) and ftype_match:
        return (
            "nearby_fit",
            f"Same desired level ({org_level}) in neighboring state/region ({org_state})",
            org.football_type or "tackle",
            "Geography stretch — confirm travel/logistics fit",
        )

    if adjacent and (state_match or nearby_match or not states) and ftype_match and country_match:
        return (
            "adjacent_level",
            f"Same-family adjacent level ({org_level}) near athlete region",
            org.football_type or "tackle",
            "Level stretch within selected pathway — confirm eligibility",
        )

    if exact and ftype_match and country_match and states and not nearby_match:
        return (
            "national_fit",
            f"Desired level ({org_level}) outside home region — national option",
            org.football_type or "tackle",
            "Remote pathway — research fit and logistics",
        )

    if adjacent and ftype_match and country_match:
        return (
            "adjacent_level",
            f"Same-family adjacent level ({org_level}) — national geography",
            org.football_type or "tackle",
            "Level + geography stretch within selected pathway",
        )

    if _alternative_eligible(org_level, intent) and ftype_match and country_match:
        return (
            "pathway_alternative",
            f"Same-family expansion ({org_level}) outside Top 25 neighbor set",
            org.football_type or "unknown",
            "Additional-target pathway only — not a Best 25 primary match",
        )

    # Intentionally no football-type+country national_fit fallback (pro leak).
    return (
        "fallback_research",
        "Outside approved level/geography policy for this athlete intent",
        org.football_type or "unknown",
        "Excluded from intent-aligned ranking unless fallbacks are explicitly enabled for research",
    )


def rank_orgs_for_expansion(
    orgs: list[FootballOrganization],
    athlete: dict[str, str],
    contacts: list[FootballContact],
) -> list[tuple[int, str, FootballOrganization]]:
    """Score and tier-sort organizations after hard pathway filtering."""
    intent = derive_athlete_intent(athlete)
    scored: list[tuple[int, str, FootballOrganization]] = []
    for org in orgs:
        # Hard filter: must be eligible for additional OR best_25 to enter ranking pool.
        ok_best, _ = org_eligible_for_slot(org.opportunity_level, intent, slot="best_25")
        ok_add, _ = org_eligible_for_slot(org.opportunity_level, intent, slot="additional")
        if not ok_best and not ok_add:
            continue
        if not _football_type_match(org, athlete):
            continue

        base = _score_org_for_athlete(org, athlete, contacts)
        org_contacts = [c for c in contacts if c.organization_id == org.organization_id]
        is_fallback = all(
            c.verification_status == "fallback_only" or c.contact_priority == "fallback"
            for c in org_contacts if c.athlete_use_allowed
        ) if org_contacts else False
        tier, _, _, _ = _classify_expansion_tier(
            org, athlete, is_fallback=False, intent=intent,
        )
        if tier == "fallback_research":
            continue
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
    intent: AthleteIntent | None = None,
    final_score: int | None = None,
) -> dict[str, str]:
    intent = intent or derive_athlete_intent(athlete)
    tier, fit_reason, pathway_type, risk_warning = _classify_expansion_tier(
        org, athlete, is_fallback=False, intent=intent,
    )
    if is_fallback:
        risk_warning = (
            (risk_warning + " · Fallback-only contact — verify carefully before outreach").strip(" ·")
        )
        if "fallback" not in fit_reason.lower():
            fit_reason = fit_reason + " (fallback-only contact path)"
    why = best_contact.get("why_this_contact", "")
    if is_fallback and "fallback" not in why.lower():
        why = (why + " · Fallback-only path").strip(" ·")

    canonical = normalize_opportunity_level(org.opportunity_level)
    match = level_match_type(org.opportunity_level, intent)
    breakdown = score_org_breakdown(org, athlete, [])
    states, _regions = _parse_states_regions(athlete.get("states_regions", ""))
    org_state = org.state_province.upper()
    if states and org_state in states:
        geo = "home_state"
    elif states:
        nearby = _nearby_states(states, _regions)
        geo = "nearby" if org_state in nearby else "national"
    else:
        geo = "unspecified_region"

    relaxation = ""
    if match == "adjacent_same_family":
        relaxation = (
            f"same_family_adjacent|requested={','.join(sorted(intent.exact_levels))}"
            f"|returned={canonical}"
        )
    elif match == "same_family_expansion":
        relaxation = (
            f"same_family_expansion|requested={','.join(sorted(intent.exact_levels))}"
            f"|returned={canonical}"
        )

    hard_ok_best, excl_best = org_eligible_for_slot(org.opportunity_level, intent, slot="best_25")
    hard_ok_add, excl_add = org_eligible_for_slot(org.opportunity_level, intent, slot="additional")

    return {
        "expansion_tier": tier,
        "fit_reason": fit_reason,
        "pathway_type": pathway_type,
        "why_recommended": why or fit_reason,
        "risk_warning": risk_warning,
        "next_action": best_contact.get("next_action", "Verify official source URL before outreach"),
        "intent_family": intent.primary_family,
        "requested_levels": ",".join(sorted(intent.exact_levels)),
        "organization_level": canonical,
        "level_match_type": match,
        "geography_match_type": geo,
        "football_type_match": "true" if _football_type_match(org, athlete) else "false",
        "academic_fit_status": breakdown.get("academic_status", "not_evaluated"),
        "eligibility_status": "eligible" if (hard_ok_best or hard_ok_add) else "ineligible",
        "contact_verification_status": best_contact.get("verification_status", ""),
        "final_score": str(final_score if final_score is not None else breakdown.get("total", 0)),
        "score_components": breakdown.get("components_str", ""),
        "hard_constraints_passed": "true" if (hard_ok_best or hard_ok_add) else "false",
        "relaxation_applied": relaxation,
        "exclusion_reason": "" if (hard_ok_best or hard_ok_add) else (excl_best or excl_add),
        "best25_eligible": "true" if hard_ok_best and tier in BEST25_TIERS else "false",
    }


def summarize_expansion_tiers(target_rows: list[dict[str, str]]) -> dict[str, int]:
    counts: dict[str, int] = {t: 0 for t in EXPANSION_TIERS}
    for row in target_rows:
        tier = row.get("expansion_tier", "")
        if tier in counts:
            counts[tier] += 1
    return counts


# Back-compat aliases used by older tests/importers.
ADJACENT_LEVELS = {
    k: set(v) for k, v in {
        "college_d2": {"college_d3", "college_fcs", "college_fbs", "naia"},
        "college_fbs": {"college_fcs", "college_d2"},
        "college_fcs": {"college_fbs", "college_d2", "naia", "juco"},
        "juco": {"cccaa", "naia", "college_d2", "college_d3"},
        "naia": {"juco", "cccaa", "college_d2", "college_d3", "college_fcs"},
        "college_d3": {"naia", "juco", "college_d2"},
        "flag_youth": {"flag_adult", "flag_elite"},
        "flag_adult": {"flag_elite", "flag_youth"},
    }.items()
}

ALTERNATIVE_LEVELS = frozenset()  # alternatives are intent-gated; keep empty for old imports
