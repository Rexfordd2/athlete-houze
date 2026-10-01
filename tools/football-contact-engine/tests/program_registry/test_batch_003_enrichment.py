"""Batch 003 selection, Sidearm empty-body, and Prestosports identity tests."""

from __future__ import annotations

import sys
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOL_ROOT))

from src.program_registry.contact_path_enrichment import (
    BATCH_003_TIER_FLOORS,
    is_empty_or_challenge_body,
    is_malformed_path_join,
    priority_bucket_for,
    select_enrichment_batch,
)
from src.program_registry.model import FootballProgram, SUPPORTED_CANONICAL_LEVELS


def _prog(**kwargs) -> FootballProgram:
    base = dict(
        program_id="p1",
        canonical_institution_name="Example University",
        canonical_level="cccaa",
        program_status="active",
        state_province="CA",
        athletics_url="https://exampleathletics.com",
        contact_readiness="needs_contact_enrichment",
        primary_source_url="https://3c2asports.org",
        source_last_checked_at="t",
    )
    base.update(kwargs)
    return FootballProgram(**base)


def test_batch_003_tier_floors_cccaa_first():
    programs = []
    for level in SUPPORTED_CANONICAL_LEVELS:
        for n in range(50):
            programs.append(
                _prog(
                    program_id=f"{level}-{n}",
                    canonical_level=level,
                    state_province="CA" if level == "cccaa" else "TX",
                    athletics_url=f"https://ath-{level}-{n}.example.edu",
                )
            )
    # Most CCCAA previously processed — floors may reprocess.
    prior = {f"cccaa-{n}" for n in range(40)}
    selected = select_enrichment_batch(
        programs,
        best_ids=set(),
        limit=150,
        tier_floors=BATCH_003_TIER_FLOORS,
        previously_processed_ids=prior,
        prefer_unprocessed=True,
        batch="003",
    )
    counts = {}
    for p, _ in selected:
        counts[p.canonical_level] = counts.get(p.canonical_level, 0) + 1
    assert counts.get("cccaa", 0) >= 35
    assert counts.get("juco", 0) >= 30
    assert counts.get("naia", 0) >= 35
    assert counts.get("college_fcs", 0) >= 20
    assert counts.get("college_d2", 0) >= 15
    assert counts.get("college_d3", 0) >= 10
    assert counts.get("college_fbs", 0) >= 5
    assert len(selected) == 150
    assert priority_bucket_for(_prog(canonical_level="cccaa", state_province="NV"), best_ids=set(), batch="003") == "4_cccaa"


def test_empty_and_challenge_body_detection():
    assert is_empty_or_challenge_body("", 202) == "empty_body_or_challenge"
    assert is_empty_or_challenge_body("<html></html>", 200)  # short
    assert "challenge" in is_empty_or_challenge_body(
        "<html><title>Attention Required</title>cf-browser-verification</html>",
        200,
        "Attention Required",
    )
    assert is_empty_or_challenge_body(
        "<html><title>Football Coaches</title>" + ("x" * 500) + "</html>",
        200,
        "Football Coaches",
    ) == ""


def test_malformed_join_still_rejected():
    assert is_malformed_path_join("https://school.edu/athletics/index.html/sports/fball/coaches")
