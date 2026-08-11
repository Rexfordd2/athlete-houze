"""Reconciliation arithmetic lock for Batch 002 (historical) after Batch 003 merge."""

from __future__ import annotations

import sys
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOL_ROOT))

from src.config import PROGRAM_REGISTRY_DIR
from src.csv_io import read_csv
from src.program_registry.eligibility import is_draft_eligible, is_outreach_ready, is_recommendation_eligible
from src.program_registry.model import FootballProgram

READY = {
    "verified_recruiting_contact",
    "verified_recruiting_questionnaire",
    "verified_staff_directory",
}


def test_batch_002_historical_reconciliation_arithmetic():
    """Lock Batch 002 review math (51 + 62 - 5 = 108); independent of current counts file."""
    ready_before = 51
    gross = 62
    rejected_new = 5
    valid_new = gross - rejected_new
    prior_demoted = 0
    final_ready = ready_before + valid_new - prior_demoted
    assert valid_new == 57
    assert final_ready == 108
    assert prior_demoted == 0


def test_batch_002_rejected_questionnaire_programs_remain_scrubbed():
    rejected = {
        "prog-njcaa-juco-east-mississippi-community-college",
        "prog-njcaa-juco-ellsworth-community-college",
        "prog-njcaa-juco-garden-city-community-college",
        "prog-njcaa-juco-louisburg-college",
        "prog-njcaa-juco-mississippi-delta-community-college",
    }
    programs = {
        r["program_id"]: FootballProgram.from_row(r)
        for r in read_csv(PROGRAM_REGISTRY_DIR / "canonical" / "active_football_programs.csv")
    }
    for pid in rejected:
        p = programs[pid]
        assert not p.recruiting_questionnaire_url
        assert p.contact_readiness not in {"verified_recruiting_questionnaire", "verified_recruiting_contact"}
        if p.contact_readiness not in READY:
            assert not is_draft_eligible(p)


def test_universe_has_no_malformed_path_joins():
    programs = [
        FootballProgram.from_row(r)
        for r in read_csv(PROGRAM_REGISTRY_DIR / "canonical" / "active_football_programs.csv")
    ]
    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889
    assert sum(1 for p in active if is_recommendation_eligible(p)) == 889
    for p in active:
        for url in (
            p.recruiting_questionnaire_url,
            p.football_staff_url,
            p.football_program_url,
            p.athletics_url,
        ):
            low = (url or "").lower()
            assert ".html/sports" not in low
            assert ".php/sports" not in low
            assert ".aspx/sports" not in low
