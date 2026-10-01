"""Golden regression matrix: athlete intent must control Top 25."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.athlete_level_taxonomy import (
    PATHWAY_COLLEGE,
    PATHWAY_PROFESSIONAL,
    ATHLETE_INPUT_AUDIT,
    derive_athlete_intent,
    normalize_opportunity_level,
    org_eligible_for_slot,
)
from src.athlete_target_expansion import (
    _alternative_eligible,
    _classify_expansion_tier,
    rank_orgs_for_expansion,
)
from src.types import FootballContact, FootballOrganization

PRO_LEVELS = {"nfl", "cfl", "ufl", "professional", "developmental_pro", "indoor_arena", "semi_pro"}


def _org(
    oid: str,
    level: str,
    *,
    state: str = "TX",
    country: str = "US",
    ftype: str = "tackle",
    confidence: int = 100,
) -> FootballOrganization:
    return FootballOrganization(
        organization_id=oid,
        organization_name=f"Org {oid}",
        opportunity_level=level,
        state_province=state,
        country=country,
        football_type=ftype,
        confidence=confidence,
        coverage_status="complete_enough",
    )


def _contact(oid: str) -> FootballContact:
    return FootballContact(
        contact_id=f"c-{oid}",
        organization_id=oid,
        contact_name="Coach Example",
        role_bucket="recruiting",
        verification_status="verified_current",
        athlete_use_allowed=True,
        contact_priority="primary",
        source_url="https://example.com",
    )


def _athlete(**overrides: str) -> dict[str, str]:
    base = {
        "athlete_id": "golden",
        "current_level": "high_school",
        "desired_levels": "college_d2",
        "position": "WR",
        "grad_year": "2027",
        "states_regions": "TX",
        "country_preference": "US",
        "football_type": "tackle",
        "radius_miles": "250",
        "urgency": "medium",
        "notes": "",
    }
    base.update(overrides)
    return base


def test_normalize_aliases_and_casing():
    assert normalize_opportunity_level("NFL") == "nfl"
    assert normalize_opportunity_level("CFL") == "cfl"
    assert normalize_opportunity_level("UFL") == "ufl"
    assert normalize_opportunity_level("Division II") == "college_d2"
    assert normalize_opportunity_level("D2") == "college_d2"
    assert normalize_opportunity_level("NCAA Division II") == "college_d2"
    assert normalize_opportunity_level("FBS") == "college_fbs"
    assert normalize_opportunity_level("FCS") == "college_fcs"
    assert normalize_opportunity_level("Junior College") == "juco"
    assert normalize_opportunity_level("weird_league") == "unknown"
    assert normalize_opportunity_level("") == "unknown"


def test_college_intent_excludes_professional_and_unknown():
    intent = derive_athlete_intent(_athlete(desired_levels="college_d2"))
    assert intent.primary_family == PATHWAY_COLLEGE
    assert intent.allows_professional is False
    ok, reason = org_eligible_for_slot("NFL", intent, slot="best_25")
    assert ok is False
    assert "pathway_mismatch" in reason or "PROFESSIONAL" in reason
    ok_u, _ = org_eligible_for_slot("unknown", intent, slot="best_25")
    assert ok_u is False
    ok_d2, _ = org_eligible_for_slot("college_d2", intent, slot="best_25")
    assert ok_d2 is True


def test_national_fit_requires_level_match_not_just_ftype_country():
    athlete = _athlete(desired_levels="college_fcs")
    nfl = _org("nfl1", "NFL", state="NY", confidence=100)
    tier, reason, _, _ = _classify_expansion_tier(nfl, athlete, is_fallback=False)
    assert tier == "fallback_research"
    assert "Expanded national search" not in reason

    fcs = _org("fcs1", "college_fcs", state="CA")
    tier2, _, _, _ = _classify_expansion_tier(fcs, athlete, is_fallback=False)
    assert tier2 == "national_fit"


def test_grad_year_does_not_authorize_semi_pro():
    intent = derive_athlete_intent(_athlete(desired_levels="college_d2", grad_year="2024", current_level="college"))
    assert _alternative_eligible("semi_pro", intent) is False
    assert _alternative_eligible("developmental_pro", intent) is False
    assert _alternative_eligible("indoor_arena", intent) is False


def test_explicit_professional_intent_allows_pro():
    intent = derive_athlete_intent(_athlete(desired_levels="nfl,ufl", current_level="college", grad_year="2022"))
    assert intent.primary_family == PATHWAY_PROFESSIONAL
    assert intent.allows_professional is True
    ok, _ = org_eligible_for_slot("NFL", intent, slot="best_25")
    assert ok is True
    ok_col, reason = org_eligible_for_slot("college_d2", intent, slot="best_25")
    assert ok_col is False


def test_high_confidence_nfl_excluded_from_college_ranking_pool():
    athlete = _athlete(desired_levels="college_d2")
    orgs = [
        _org("nfl", "NFL", confidence=100),
        _org("d2a", "college_d2", state="TX", confidence=40),
        _org("d2b", "college_d2", state="OK", confidence=40),
    ]
    contacts = [_contact(o.organization_id) for o in orgs]
    ranked = rank_orgs_for_expansion(orgs, athlete, contacts)
    ids = [o.organization_id for _, _, o in ranked]
    assert "nfl" not in ids
    assert "d2a" in ids


def test_unknown_level_high_confidence_excluded():
    athlete = _athlete(desired_levels="college")
    intent = derive_athlete_intent(athlete)
    ok, reason = org_eligible_for_slot("mystery", intent, slot="best_25")
    assert ok is False
    assert "unknown" in reason


def test_empty_desired_does_not_guess_professional():
    intent = derive_athlete_intent(_athlete(desired_levels=""))
    assert intent.empty_desired is True
    assert intent.allows_professional is False
    ok, _ = org_eligible_for_slot("NFL", intent, slot="best_25")
    assert ok is False
    ok2, _ = org_eligible_for_slot("college_d2", intent, slot="best_25")
    assert ok2 is False


def test_generic_college_allows_collegiate_family_only():
    intent = derive_athlete_intent(_athlete(desired_levels="college"))
    for level in ("college_fbs", "college_fcs", "college_d2", "college_d3", "naia", "juco", "cccaa"):
        ok, _ = org_eligible_for_slot(level, intent, slot="best_25")
        assert ok is True, level
    for level in ("NFL", "CFL", "semi_pro", "youth", "high_school"):
        ok, _ = org_eligible_for_slot(level, intent, slot="best_25")
        assert ok is False, level


def test_fbs_only_exact_ranks_above_adjacent():
    athlete = _athlete(desired_levels="college_fbs")
    orgs = [
        _org("fbs", "college_fbs", state="TX", confidence=50),
        _org("d2", "college_d2", state="TX", confidence=100),
    ]
    contacts = [_contact(o.organization_id) for o in orgs]
    ranked = rank_orgs_for_expansion(orgs, athlete, contacts)
    # Best-eligible ordering: FBS only in Best; D2 may still rank as additional.
    best_only = [
        o for _, _, o in ranked
        if org_eligible_for_slot(o.opportunity_level, derive_athlete_intent(athlete), slot="best_25")[0]
    ]
    assert [o.organization_id for o in best_only] == ["fbs"]
    match_d2 = derive_athlete_intent(athlete)
    from src.athlete_level_taxonomy import level_match_type
    assert level_match_type("college_fbs", match_d2) == "exact"
    assert level_match_type("college_d2", match_d2) in ("adjacent_same_family", "same_family_expansion")


def test_naia_only_excludes_pro():
    intent = derive_athlete_intent(_athlete(desired_levels="naia"))
    assert org_eligible_for_slot("naia", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("NFL", intent, slot="best_25")[0] is False


def test_juco_only_does_not_auto_include_cccaa_in_best():
    intent = derive_athlete_intent(_athlete(desired_levels="juco"))
    assert org_eligible_for_slot("juco", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("cccaa", intent, slot="best_25")[0] is False
    assert org_eligible_for_slot("cccaa", intent, slot="additional")[0] is True
    assert org_eligible_for_slot("UFL", intent, slot="best_25")[0] is False


def test_juco_and_cccaa_both_in_best():
    intent = derive_athlete_intent(_athlete(desired_levels="juco,cccaa"))
    assert org_eligible_for_slot("juco", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("cccaa", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("college_d2", intent, slot="best_25")[0] is False
    assert org_eligible_for_slot("college_d2", intent, slot="additional")[0] is True


def test_d2_only_best_excludes_other_college_levels():
    intent = derive_athlete_intent(_athlete(desired_levels="college_d2"))
    assert intent.has_generic_family_token is False
    assert intent.top25_levels == frozenset({"college_d2"})
    for level in ("college_fbs", "college_fcs", "college_d3", "naia", "juco"):
        assert org_eligible_for_slot(level, intent, slot="best_25")[0] is False, level
        assert org_eligible_for_slot(level, intent, slot="additional")[0] is True, level
    assert org_eligible_for_slot("college_d2", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("college_d2", intent, slot="additional")[0] is False


def test_d2_plus_naia_best_only_those_two():
    intent = derive_athlete_intent(_athlete(desired_levels="college_d2,naia"))
    assert org_eligible_for_slot("college_d2", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("naia", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("college_fbs", intent, slot="best_25")[0] is False
    assert org_eligible_for_slot("college_fbs", intent, slot="additional")[0] is True


def test_specific_d2_not_treated_as_generic_college():
    specific = derive_athlete_intent(_athlete(desired_levels="college_d2"))
    generic = derive_athlete_intent(_athlete(desired_levels="college"))
    assert specific.has_generic_family_token is False
    assert generic.has_generic_family_token is True
    assert specific.top25_levels == frozenset({"college_d2"})
    assert "college_fbs" in generic.top25_levels
    assert "college_fbs" not in specific.top25_levels


def test_fbs_high_confidence_excluded_from_d2_best_pool():
    athlete = _athlete(desired_levels="college_d2")
    orgs = [
        _org("fbs", "college_fbs", state="TX", confidence=100),
        _org("d2", "college_d2", state="OK", confidence=40),
    ]
    contacts = [_contact(o.organization_id) for o in orgs]
    ranked = rank_orgs_for_expansion(orgs, athlete, contacts)
    best_ids = [
        o.organization_id for _, _, o in ranked
        if org_eligible_for_slot(o.opportunity_level, derive_athlete_intent(athlete), slot="best_25")[0]
    ]
    assert best_ids == ["d2"]
    add_ids = [
        o.organization_id for _, _, o in ranked
        if org_eligible_for_slot(o.opportunity_level, derive_athlete_intent(athlete), slot="additional")[0]
    ]
    assert "fbs" in add_ids


def test_naia_only_best():
    intent = derive_athlete_intent(_athlete(desired_levels="naia"))
    assert org_eligible_for_slot("naia", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("college_d2", intent, slot="best_25")[0] is False
    assert org_eligible_for_slot("NFL", intent, slot="best_25")[0] is False


def test_zero_exact_allows_empty_best_with_additional():
    intent = derive_athlete_intent(_athlete(desired_levels="club_college"))
    # No club_college orgs required — eligibility alone: Best only club_college.
    assert intent.top25_levels == frozenset({"club_college"})
    assert org_eligible_for_slot("college_d2", intent, slot="best_25")[0] is False
    assert org_eligible_for_slot("college_d2", intent, slot="additional")[0] is True


def test_transfer_college_athlete_college_only():
    athlete = _athlete(current_level="college", desired_levels="college_d2", grad_year="2024")
    intent = derive_athlete_intent(athlete)
    assert intent.primary_family == PATHWAY_COLLEGE
    assert org_eligible_for_slot("college_d2", intent, slot="best_25")[0] is True
    assert org_eligible_for_slot("developmental_pro", intent, slot="best_25")[0] is False


def test_future_grad_year_no_pro_alternative():
    athlete = _athlete(grad_year="2028", desired_levels="college_fcs")
    intent = derive_athlete_intent(athlete)
    assert _alternative_eligible("semi_pro", intent) is False


def test_deterministic_rank_order():
    athlete = _athlete(desired_levels="college_d2")
    orgs = [
        _org("b", "college_d2", state="TX", confidence=40),
        _org("a", "college_d2", state="TX", confidence=40),
    ]
    contacts = [_contact(o.organization_id) for o in orgs]
    r1 = [o.organization_id for _, _, o in rank_orgs_for_expansion(orgs, athlete, contacts)]
    r2 = [o.organization_id for _, _, o in rank_orgs_for_expansion(list(reversed(orgs)), athlete, contacts)]
    assert r1 == r2


def test_input_audit_covers_required_fields():
    required = {
        "current_level", "desired_levels", "position", "grad_year", "states_regions",
        "country_preference", "football_type", "radius_miles", "academic_gpa_optional",
        "film_link_optional", "profile_link_optional", "urgency", "notes",
    }
    assert required.issubset(set(ATHLETE_INPUT_AUDIT))


@pytest.mark.parametrize(
    "desired,forbidden",
    [
        ("college_d2", PRO_LEVELS | {"youth", "high_school", "unknown"}),
        ("college", PRO_LEVELS | {"youth", "high_school"}),
        ("college_fbs", PRO_LEVELS),
        ("naia", PRO_LEVELS),
        ("juco,cccaa", PRO_LEVELS),
    ],
)
def test_college_profiles_forbid_pro_in_best25(desired: str, forbidden: set[str]):
    intent = derive_athlete_intent(_athlete(desired_levels=desired))
    for level in forbidden:
        ok, _ = org_eligible_for_slot(level, intent, slot="best_25")
        assert ok is False, level
