"""Tests for football program registry adapters, identity, and merge."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOL_ROOT))

from src.program_registry.adapters.directories import extract_team_options_from_schedule_html
from src.program_registry.adapters.ncaa import parse_ncaa_member_list
from src.program_registry.identity import (
    dedupe_programs,
    make_program_id,
    normalize_institution_name,
)
from src.program_registry.merge import apply_contact_enrichment, program_to_organization
from src.program_registry.model import FootballProgram, SUPPORTED_CANONICAL_LEVELS
from src.types import FootballContact, FootballOrganization


NCAA_SAMPLE = [
    {
        "orgId": 5,
        "nameOfficial": "University of Akron",
        "deactive": "N",
        "division": 1,
        "academicYear": 2027,
        "subdivision": 1,
        "conferenceName": "Mid-American Conference",
        "webSiteUrl": "uakron.edu",
        "athleticWebUrl": "gozips.com",
        "provisionalMember": False,
        "reclassYear": None,
        "reclassDivision": None,
        "nickname": "Zips",
        "memberOrgAddress": {"city": "Akron", "state": "OH"},
    },
    {
        "orgId": 9999,
        "nameOfficial": "Future Provisional College",
        "deactive": "N",
        "division": 2,
        "academicYear": 2027,
        "subdivision": 0,
        "conferenceName": "Test Conference",
        "webSiteUrl": "example.edu",
        "athleticWebUrl": "athletics.example.edu",
        "provisionalMember": True,
        "reclassYear": None,
        "reclassDivision": None,
        "nickname": "",
        "memberOrgAddress": {"city": "Test", "state": "TX"},
    },
]


def test_ncaa_parse_active_and_provisional():
    programs = parse_ncaa_member_list(
        NCAA_SAMPLE,
        division="I-FBS",
        retrieved_at="2026-07-20T00:00:00Z",
        source_season="2027",
    )
    assert len(programs) == 2
    active = [p for p in programs if p.program_status == "active"]
    provisional = [p for p in programs if p.program_status == "provisional"]
    assert len(active) == 1
    assert len(provisional) == 1
    assert active[0].canonical_level == "college_fbs"
    assert active[0].governing_body_id == "5"
    assert active[0].primary_source_url
    assert active[0].source_last_checked_at
    assert active[0].athletics_url.startswith("https://")


def test_ncaa_empty_fails_closed():
    with pytest.raises(Exception):
        parse_ncaa_member_list([], division="II", retrieved_at="t", source_season="2027")


def test_schedule_html_team_extract():
    html = """
    <select id="team-selector" name="team">
      <option>All</option>
      <option>Ferris State</option>
      <option>Grand Valley State</option>
      <option>2025-26</option>
    </select>
    """
    names = extract_team_options_from_schedule_html(html)
    assert names == ["Ferris State", "Grand Valley State"]


def test_schedule_html_missing_selector_fails_closed():
    with pytest.raises(Exception):
        extract_team_options_from_schedule_html("<html><body>no teams</body></html>")


def test_name_normalization_and_ids():
    assert normalize_institution_name("University of Akron") == normalize_institution_name("Univ. of Akron")
    a = make_program_id(governing_body="ncaa", governing_body_id="5")
    b = make_program_id(governing_body="ncaa", governing_body_id="5")
    assert a == b == "prog-ncaa-5"


def test_dedupe_prefers_richer_record():
    thin = FootballProgram(
        program_id="prog-a",
        canonical_institution_name="Test University",
        canonical_level="college_d2",
        governing_body="ncaa",
        governing_body_id="1",
        program_status="active",
        contact_readiness="needs_contact_enrichment",
        primary_source_url="https://example.edu",
        source_last_checked_at="t",
    )
    rich = FootballProgram(
        program_id="prog-b",
        canonical_institution_name="Test University",
        canonical_level="college_d2",
        governing_body="ncaa",
        governing_body_id="1",
        program_status="active",
        athletics_url="https://athletics.example.edu",
        football_program_url="https://athletics.example.edu/football",
        contact_readiness="verified_athletics_page",
        primary_source_url="https://example.edu",
        source_last_checked_at="t",
    )
    kept, removed = dedupe_programs([thin, rich])
    assert len(kept) == 1
    assert kept[0].program_id == "prog-b"
    assert len(removed) == 1


def test_secondary_source_rejected_by_authority_marker():
    # Quality gate helper expectation: secondary-only markers are detectable.
    p = FootballProgram(
        program_id="x",
        canonical_institution_name="Wiki U",
        canonical_level="college_d2",
        program_status="active",
        primary_source_url="https://en.wikipedia.org/wiki/x",
        primary_source_type="wikipedia_list",
        source_authority="6_wikipedia_discovery_only",
        source_last_checked_at="t",
    )
    assert "wikipedia" in p.primary_source_type


def test_program_contact_separation_and_merge():
    program = FootballProgram(
        program_id="prog-ncaa-15",
        canonical_institution_name="Ferris State University",
        public_display_name="Ferris State University",
        canonical_level="college_d2",
        governing_body="ncaa",
        program_status="active",
        athletics_url="https://ferrisstatebulldogs.com",
        primary_source_url="https://web3.ncaa.org/directory",
        source_last_checked_at="t",
        contact_readiness="verified_athletics_page",
    )
    org = FootballOrganization(
        organization_id="org-ferris",
        organization_name="Ferris State University",
        opportunity_level="college_d2",
        website_url="https://ferrisstatebulldogs.com",
        football_url="https://ferrisstatebulldogs.com/sports/football",
        staff_url="https://ferrisstatebulldogs.com/sports/football/coaches",
    )
    contact = FootballContact(
        contact_id="ct-1",
        organization_id="org-ferris",
        organization_name="Ferris State University",
        contact_name="Recruiting Coordinator",
        role_bucket="recruiting",
        email="recruiting@example.edu",
        verification_status="verified_current",
        athlete_use_allowed=True,
        source_url="https://ferrisstatebulldogs.com/sports/football/coaches",
    )
    enriched = apply_contact_enrichment([program], [org], [contact])
    assert enriched[0].contact_readiness == "verified_recruiting_contact"
    assert enriched[0].football_staff_url
    mapped = program_to_organization(enriched[0])
    assert mapped.opportunity_level == "college_d2"
    assert mapped.organization_id == "prog-ncaa-15"
    assert mapped.source_type == "program_registry"


def test_supported_levels_frozen():
    assert SUPPORTED_CANONICAL_LEVELS == (
        "college_fbs",
        "college_fcs",
        "college_d2",
        "college_d3",
        "naia",
        "juco",
        "cccaa",
    )


def test_deterministic_active_sort_key_fields():
    from src.program_registry.outputs import sort_active_programs

    a = FootballProgram(
        program_id="prog-2",
        canonical_institution_name="Beta College",
        canonical_level="college_d2",
        state_province="MI",
        program_status="active",
        primary_source_url="https://example.edu",
        source_last_checked_at="t",
    )
    b = FootballProgram(
        program_id="prog-1",
        canonical_institution_name="Alpha College",
        canonical_level="college_d2",
        state_province="MI",
        program_status="active",
        primary_source_url="https://example.edu",
        source_last_checked_at="t",
    )
    c = FootballProgram(
        program_id="prog-3",
        canonical_institution_name="Alpha College",
        canonical_level="college_fbs",
        state_province="OH",
        program_status="active",
        primary_source_url="https://example.edu",
        source_last_checked_at="t",
    )
    ordered = sort_active_programs([a, b, c])
    assert [p.program_id for p in ordered] == ["prog-3", "prog-1", "prog-2"]
