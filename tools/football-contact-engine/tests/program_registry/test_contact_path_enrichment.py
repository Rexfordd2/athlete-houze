"""Tests for contact-path enrichment batch 001 — no live network required."""

from __future__ import annotations

import sys
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOL_ROOT))

from src.program_registry.contact_path_enrichment import (
    BATCH_FIELDNAMES,
    EnrichmentRecord,
    assign_readiness,
    classify_questionnaire_page,
    classify_staff_page,
    extract_role_based_recruiting_email,
    is_soft_404,
    priority_bucket_for,
    recheck_date_for,
    same_official_family,
    select_enrichment_batch,
)
from src.program_registry.eligibility import is_draft_eligible, is_outreach_ready
from src.program_registry.model import FootballProgram, SUPPORTED_CANONICAL_LEVELS


def _prog(**kwargs) -> FootballProgram:
    base = dict(
        program_id="p1",
        canonical_institution_name="Example University",
        canonical_level="college_d2",
        program_status="active",
        state_province="CA",
        athletics_url="https://athletics.example.edu",
        contact_readiness="verified_athletics_page",
        primary_source_url="https://ncaa.org",
        source_last_checked_at="t",
    )
    base.update(kwargs)
    return FootballProgram(**base)


def test_same_official_family_accepts_athletics_host():
    assert same_official_family(
        "https://athletics.example.edu/sports/football",
        "https://www.example.edu",
    )
    assert same_official_family(
        "https://asugrizzlies.com/sports/football/coaches",
        "https://www.asugrizzlies.com",
    )


def test_same_official_family_rejects_third_party():
    assert not same_official_family(
        "https://en.wikipedia.org/wiki/Example",
        "https://athletics.example.edu",
    )
    assert not same_official_family(
        "https://www.ncsa.com/school/example",
        "https://athletics.example.edu",
    )


def test_soft_404_detection():
    assert is_soft_404("https://example.com/404", "<html></html>", 200)
    assert is_soft_404("https://example.com/page", "", 404)
    assert is_soft_404(
        "https://example.com/sports/football/recruit",
        "<title>404 Not Found - Example</title>",
        200,
    )
    assert is_soft_404(
        "https://example.com/sports/football/recruit",
        "<title>This page has has a new home.</title>",
        200,
    )
    assert not is_soft_404(
        "https://example.com/sports/football/coaches",
        "<title>Football Coaches</title>",
        200,
    )


def test_questionnaire_rejects_dead_recruit_paths():
    ok, reason = classify_questionnaire_page(
        "Not found - Chabot College",
        "<html>not found football recruit</html>",
        "https://www.chabotcollege.edu/athletics/sports/football/recruit",
    )
    assert not ok
    assert "dead" in reason or "404" in reason or "soft" in reason


def test_questionnaire_rejects_publicity_and_admissions():
    ok, reason = classify_questionnaire_page(
        "Student-Athlete Publicity Questionnaire",
        "<html>football publicity</html>",
        "https://athletics.example.edu/form/3",
    )
    assert not ok
    assert "publicity" in reason

    ok2, _reason2 = classify_questionnaire_page(
        "Undergraduate Admissions Application",
        "<html>apply now</html>",
        "https://www.example.edu/admissions/apply",
    )
    assert not ok2


def test_questionnaire_accepts_prospective_athlete_form():
    ok, reason = classify_questionnaire_page(
        "Prospective Athlete Form - Example Athletics",
        "<html><form>football prospect questionnaire</form></html>",
        "https://athletics.example.edu/form/3",
    )
    assert ok
    assert "recruiting" in reason or "prospective" in reason or "questionnaire" in reason


def test_staff_page_requires_football():
    ok, _ = classify_staff_page(
        "Football Coaches",
        "<html>head coach staff directory football</html>",
        "https://athletics.example.edu/sports/football/coaches",
    )
    assert ok
    bad, _ = classify_staff_page(
        "Staff Directory",
        "<html>general athletics staff</html>",
        "https://athletics.example.edu/staff",
    )
    assert not bad


def test_role_based_email_only():
    email, role = extract_role_based_recruiting_email(
        'Contact <a href="mailto:recruiting@athletics.example.edu">recruiting</a>'
    )
    assert email == "recruiting@athletics.example.edu"
    assert role == "published_recruiting_inbox"

    personal, _ = extract_role_based_recruiting_email(
        'Email <a href="mailto:john.smith@athletics.example.edu">Coach Smith</a>'
    )
    assert personal == ""

    coachish, _ = extract_role_based_recruiting_email(
        "mailto:recruiting.coach@athletics.example.edu"
    )
    assert coachish == ""


def test_batch_selection_priority_and_all_tiers():
    programs = []
    # Best-target D3
    programs.append(_prog(program_id="best-1", canonical_level="college_d3", state_province="OH"))
    # CA / TX / tiers — enough rows to satisfy Batch 002 floors without collapsing.
    for i, level in enumerate(SUPPORTED_CANONICAL_LEVELS):
        for n in range(45):
            programs.append(
                _prog(
                    program_id=f"lvl-{i}-{n}",
                    canonical_level=level,
                    state_province="CA" if level == "cccaa" else ("TX" if level == "college_d2" else "NY"),
                    athletics_url=f"https://ath{i}-{n}.example.edu",
                    contact_readiness="needs_contact_enrichment",
                )
            )
    # Already ready should be skipped
    programs.append(
        _prog(
            program_id="ready-1",
            football_staff_url="https://ath.example.edu/coaches",
            contact_readiness="verified_staff_directory",
        )
    )
    selected = select_enrichment_batch(programs, best_ids={"best-1"}, limit=150)
    ids = [p.program_id for p, _ in selected]
    assert "best-1" in ids
    assert "ready-1" not in ids
    levels = {p.canonical_level for p, _ in selected}
    assert levels == set(SUPPORTED_CANONICAL_LEVELS)
    assert priority_bucket_for(programs[0], best_ids={"best-1"}) == "1_best_target"
    assert priority_bucket_for(
        _prog(program_id="n1", canonical_level="naia", state_province="OK"),
        best_ids=set(),
        batch="002",
    ) == "4_naia"
    assert priority_bucket_for(
        _prog(program_id="c1", canonical_level="cccaa", state_province="OR"),
        best_ids=set(),
        batch="003",
    ) == "4_cccaa"


def test_draft_safety_football_and_athletics_only():
    fb = _prog(
        football_program_url="https://athletics.example.edu/sports/football",
        contact_readiness="verified_football_page",
    )
    assign_readiness(fb)
    assert fb.contact_readiness == "verified_football_page"
    assert not is_outreach_ready(fb)
    assert not is_draft_eligible(fb)

    ath = _prog(contact_readiness="verified_athletics_page")
    assert not is_draft_eligible(ath)

    q = _prog(
        recruiting_questionnaire_url="https://athletics.example.edu/form/3",
        contact_readiness="verified_recruiting_questionnaire",
    )
    assert is_outreach_ready(q)
    assert is_draft_eligible(q)


def test_recheck_policy_days():
    assert recheck_date_for("verified_staff_directory", "2026-07-20T00:00:00+00:00") == "2026-08-19"
    assert recheck_date_for("verified_recruiting_questionnaire", "2026-07-20T00:00:00+00:00") == "2026-09-18"
    assert recheck_date_for("verified_athletics_page", "2026-07-20T00:00:00+00:00") == "2026-10-18"


def test_batch_row_schema():
    p = _prog(
        football_staff_url="https://athletics.example.edu/sports/football/coaches",
        contact_readiness="verified_staff_directory",
    )
    rec = EnrichmentRecord(
        program=p,
        priority_bucket="2_california",
        verified_at="t",
        recheck_date="2026-08-19",
    )
    row = rec.to_batch_row()
    assert set(BATCH_FIELDNAMES) <= set(row.keys())
    assert row["draft_eligible"] == "true"
    assert row["approved_public_recruiting_email"] == ""
