"""Reconciliation arithmetic lock for Batch 002 review findings."""

from __future__ import annotations

import json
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


def test_batch_002_readiness_reconciliation_counts():
    counts = json.loads(
        (PROGRAM_REGISTRY_DIR / "canonical" / "football_contact_readiness_counts.json").read_text(
            encoding="utf-8"
        )
    )
    recon = counts.get("reconciliation") or {}
    assert recon.get("ready_before") == 51
    assert recon.get("gross_candidates") == 62
    assert recon.get("rejected_new_candidates") == 5
    assert recon.get("valid_new_ready") == 57
    assert recon.get("prior_ready_demoted") == 0
    assert recon.get("final_ready") == 108
    assert recon.get("passed") is True
    assert counts.get("prior_ready_demoted_during_batch_002") == 0
    assert counts.get("batch_002_candidates_rejected_during_validation") == 5
    assert counts.get("outreach_ready_total") == 108


def test_universe_ready_matches_reconciliation():
    programs = [
        FootballProgram.from_row(r)
        for r in read_csv(PROGRAM_REGISTRY_DIR / "canonical" / "active_football_programs.csv")
    ]
    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889
    assert sum(1 for p in active if is_recommendation_eligible(p)) == 889
    assert sum(1 for p in active if is_outreach_ready(p)) == 108
    assert sum(1 for p in active if is_draft_eligible(p)) == 108
    # No malformed joined questionnaire paths remain.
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


def test_rejected_questionnaire_programs_not_draft_eligible_via_questionnaire():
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
        # May still be draft eligible only if a different verified staff path exists (none for these five).
        if p.contact_readiness not in READY:
            assert not is_draft_eligible(p)
