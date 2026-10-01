"""Reconciliation arithmetic lock for Batch 003."""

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


def test_batch_003_readiness_reconciliation_counts():
    counts = json.loads(
        (PROGRAM_REGISTRY_DIR / "canonical" / "football_contact_readiness_counts.json").read_text(
            encoding="utf-8"
        )
    )
    assert counts.get("batch_id") == "003"
    recon = counts.get("reconciliation") or {}
    assert recon.get("ready_before") == 108
    assert recon.get("gross_candidates") == 65
    assert recon.get("rejected_new_candidates") == 0
    assert recon.get("valid_new_ready") == 65
    assert recon.get("prior_ready_demoted") == 0
    assert recon.get("final_ready") == 173
    assert recon.get("passed") is True
    assert counts.get("prior_ready_demoted_during_batch_003") == 0
    assert counts.get("batch_003_candidates_rejected_during_validation") == 0
    assert counts.get("outreach_ready_total") == 173
    assert counts.get("universe_active") == 889
    assert counts.get("recommendation_eligible") == 889


def test_universe_ready_matches_batch_003_reconciliation():
    programs = [
        FootballProgram.from_row(r)
        for r in read_csv(PROGRAM_REGISTRY_DIR / "canonical" / "active_football_programs.csv")
    ]
    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889
    assert sum(1 for p in active if is_recommendation_eligible(p)) == 889
    assert sum(1 for p in active if is_outreach_ready(p)) == 173
    assert sum(1 for p in active if is_draft_eligible(p)) == 173


def test_batch_003_csv_ready_count_is_sixty_five():
    rows = read_csv(PROGRAM_REGISTRY_DIR / "canonical" / "football_contact_enrichment_batch_003.csv")
    assert len(rows) == 150
    ready = [r for r in rows if (r.get("contact_readiness") or "") in READY]
    assert len(ready) == 65
    assert all((r.get("draft_eligible") or "").lower() == "true" for r in ready)
    assert all((r.get("contact_readiness") or "") == "verified_staff_directory" for r in ready)
    # CCCAA remains non-ready in this batch (Sidearm staff discovery gap).
    assert not any((r.get("canonical_level") or "") == "cccaa" and (r.get("contact_readiness") or "") in READY for r in rows)
