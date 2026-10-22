"""Tests for path enrichment eligibility and draft safety."""

from __future__ import annotations

import sys
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOL_ROOT))

from src.best_contact_path import select_best_contact_path_for_organization
from src.athlete_board import _draft_outreach
from src.program_registry.eligibility import (
    is_draft_eligible,
    is_outreach_ready,
    is_recommendation_eligible,
    next_action_for_program,
    outreach_draft_decision,
)
from src.program_registry.identity import normalize_institution_name
from src.program_registry.merge import program_to_organization
from src.program_registry.model import FootballProgram
from src.types import FootballOrganization


def test_normalize_keeps_saint_not_state():
    assert "state" not in normalize_institution_name("St. Francis")
    assert normalize_institution_name("St. Francis") == "st francis"


def test_recommendation_eligible_with_institution_only():
    p = FootballProgram(
        program_id="p1",
        canonical_institution_name="Example NAIA",
        canonical_level="naia",
        program_status="active",
        football_type="tackle",
        institution_url="https://example.edu",
        primary_source_url="https://naia.org",
        contact_readiness="verified_athletics_page",
        source_last_checked_at="t",
    )
    assert is_recommendation_eligible(p)
    assert not is_outreach_ready(p)
    assert not is_draft_eligible(p)
    assert "athletics" in next_action_for_program(p).lower() or "enrichment" in next_action_for_program(p).lower() or "football" in next_action_for_program(p).lower() or "administration" in next_action_for_program(p).lower()


def test_outreach_ready_requires_actionable_path():
    p = FootballProgram(
        program_id="p2",
        canonical_institution_name="Example",
        canonical_level="college_d2",
        program_status="active",
        athletics_url="https://athletics.example.edu",
        football_staff_url="https://athletics.example.edu/staff",
        contact_readiness="verified_staff_directory",
        primary_source_url="https://ncaa.org",
        source_last_checked_at="t",
    )
    assert is_recommendation_eligible(p)
    assert is_outreach_ready(p)
    assert is_draft_eligible(p)


def test_athletics_page_only_not_drafted_via_contact_path():
    org = FootballOrganization(
        organization_id="prog-1",
        organization_name="Example",
        opportunity_level="naia",
        website_url="https://example.edu/athletics",
        source_type="program_registry",
        source_official=True,
    )
    best = select_best_contact_path_for_organization(org, [], [], {})
    assert best["verification_status"] == "fallback_only"
    assert best["best_email"] == ""
    assert best["best_contact_id"] == ""
    assert "needs_contact_enrichment" in best["warnings"]


def test_all_active_canonical_programs_have_paths():
    from src.csv_io import read_csv
    from src.config import PROGRAM_REGISTRY_DIR
    from src.program_registry.model import FootballProgram

    rows = read_csv(PROGRAM_REGISTRY_DIR / "canonical" / "active_football_programs.csv")
    programs = [FootballProgram.from_row(r) for r in rows]
    assert len(programs) == 889
    missing = [
        p.canonical_institution_name
        for p in programs
        if not (p.institution_url or p.athletics_url or p.football_program_url)
    ]
    assert missing == []
    from src.program_registry.eligibility import is_recommendation_eligible
    assert sum(1 for p in programs if is_recommendation_eligible(p)) == 889


def test_synthetic_verified_contact_exports_a_copy_only_draft():
    eligible = {
        "organization_name": "Synthetic Eligible College",
        "verification_status": "verified_current",
        "best_contact_path_type": "recruiting_questionnaire",
        "best_contact_id": "synthetic-contact-1",
        "best_email": "",
        "warnings": "",
        "catalog_verification": "verified",
    }
    assert outreach_draft_decision(eligible) == "export"
    subject, body = _draft_outreach(
        {
            "athlete_name_optional": "Synthetic Athlete",
            "position": "WR",
            "grad_year": "2028",
            "film_link_optional": "https://example.test/film",
        },
        "Synthetic Eligible College",
        "recruiting questionnaire",
    )
    assert "Synthetic Eligible College" in subject
    assert "Draft only" in body
    assert "No email is sent" in body
    assert "@" not in body

    fallback = {
        "organization_name": "Synthetic Eligible College",
        "verification_status": "fallback_only",
        "best_contact_path_type": "general_athletics",
        "best_contact_id": "",
        "best_email": "",
        "warnings": "needs_contact_enrichment",
    }
    assert outreach_draft_decision(fallback) == "needs_contact_enrichment"
    source_reported = {**eligible, "catalog_verification": "source_reported", "best_contact_id": ""}
    assert outreach_draft_decision(source_reported) == "source_reported_unverified"
    missing_contact = {
        "organization_name": "Synthetic Eligible College",
        "verification_status": "verified_athletics_page",
        "best_contact_path_type": "program_page",
        "best_contact_id": "",
        "warnings": "",
    }
    assert outreach_draft_decision(missing_contact) == "missing_verified_contact"


def test_program_to_org_marks_eligibility_flags():
    p = FootballProgram(
        program_id="prog-x",
        canonical_institution_name="Example",
        public_display_name="Example",
        canonical_level="juco",
        program_status="active",
        institution_url="https://example.edu",
        contact_readiness="verified_athletics_page",
        primary_source_url="https://njcaa.org",
        source_last_checked_at="t",
    )
    org = program_to_organization(p)
    assert "recommendation_eligible=true" in org.notes
    assert "outreach_ready=false" in org.notes
    assert "draft_eligible=false" in org.notes
