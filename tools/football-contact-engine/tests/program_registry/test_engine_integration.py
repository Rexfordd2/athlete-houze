"""Regression: exact-level filtering with program-registry universe."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOL_ROOT))

from src.athlete_level_taxonomy import derive_athlete_intent, is_eligible_for_best_target
from src.best_contact_path import select_best_contact_path_for_organization
from src.program_registry.merge import program_to_organization
from src.program_registry.model import FootballProgram
from src.types import FootballOrganization


def test_program_registry_org_exact_level_eligible():
    program = FootballProgram(
        program_id="prog-ncaa-d2-1",
        canonical_institution_name="Ferris State University",
        public_display_name="Ferris State University",
        canonical_level="college_d2",
        athletics_url="https://ferrisstatebulldogs.com",
        primary_source_url="https://web3.ncaa.org/directory",
        program_status="active",
        contact_readiness="verified_athletics_page",
        source_last_checked_at="t",
    )
    org = program_to_organization(program)
    intent = derive_athlete_intent({
        "desired_levels": "college_d2",
        "current_level": "high_school",
        "football_type": "tackle",
        "country_preference": "US",
    })
    ok, reason = is_eligible_for_best_target(org.opportunity_level, intent)
    assert ok, reason
    # Wrong level excluded
    intent_fbs = derive_athlete_intent({
        "desired_levels": "college_fbs",
        "current_level": "high_school",
        "football_type": "tackle",
        "country_preference": "US",
    })
    ok_fbs, _ = is_eligible_for_best_target(org.opportunity_level, intent_fbs)
    assert not ok_fbs


def test_program_only_path_is_enrichment_fallback_not_invented_contact():
    org = FootballOrganization(
        organization_id="prog-ncaa-1",
        organization_name="Example D2",
        opportunity_level="college_d2",
        website_url="https://example-athletics.edu",
        source_type="program_registry",
        source_official=True,
    )
    best = select_best_contact_path_for_organization(org, [], [], {})
    assert best["verification_status"] == "fallback_only"
    assert "needs_contact_enrichment" in best["warnings"]
    assert best["best_email"] == ""
    assert best["best_contact_id"] == ""


def test_no_professional_in_supported_registry_levels():
    from src.program_registry.model import SUPPORTED_CANONICAL_LEVELS
    from src.athlete_level_taxonomy import PROFESSIONAL_LEVELS

    assert not (set(SUPPORTED_CANONICAL_LEVELS) & set(PROFESSIONAL_LEVELS))
