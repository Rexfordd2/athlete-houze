"""Tests for Football Opportunity Contact Engine."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.confidence import classify_confidence, score_contact, score_organization
from src.config import DOCS_DIR, OUTPUTS_DIR
from src.csv_io import read_csv
from src.pipeline import dedupe_contacts, write_verified_starter_pack
from src.registry import build_source_registry, load_source_registry
from src.search_enrichment import is_rejected_domain, score_search_result
from src.starter_pack import build_starter_pack
from src.types import FootballContact, FootballOrganization


@pytest.fixture(autouse=True)
def _ensure_outputs():
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


def test_cli_help_works():
    result = subprocess.run(
        [sys.executable, str(TOOL_ROOT / "run.py"), "--help"],
        capture_output=True,
        text=True,
        cwd=TOOL_ROOT,
    )
    assert result.returncode == 0
    assert "Football Contact Verification" in result.stdout or "football-contact-engine" in result.stdout


def test_source_registry_loads():
    build_source_registry()
    sources = load_source_registry()
    assert len(sources) >= 30
    assert "source_id" in sources[0]
    assert "adapter_name" in sources[0]


def test_starter_pack_writes_non_empty_outputs():
    result = write_verified_starter_pack()
    assert len(result.organizations) >= 50
    assert len(result.contacts) >= 50
    assert len(result.opportunities) >= 20
    assert OUTPUTS_DIR.joinpath("discovered_organizations.csv").exists()
    assert OUTPUTS_DIR.joinpath("football_contacts.csv").exists()


def test_all_output_rows_have_source_url_or_sample():
    write_verified_starter_pack()
    for filename in ("discovered_organizations.csv", "football_contacts.csv", "football_opportunities.csv"):
        rows = read_csv(OUTPUTS_DIR / filename)
        assert rows, f"{filename} should not be empty"
        for row in rows:
            has_source = bool(row.get("source_url"))
            is_sample = "sample" in row.get("organization_name", "").lower() or "fictional" in row.get("notes", "").lower()
            assert has_source or is_sample, f"Row missing source_url in {filename}: {row}"


def test_no_private_minor_parent_fields():
    write_verified_starter_pack()
    forbidden = ("parent_email", "parent_phone", "student_id", "minor_age", "guardian_phone")
    contacts = read_csv(OUTPUTS_DIR / "football_contacts.csv")
    for row in contacts:
        for field in forbidden:
            assert field not in row or not row[field]


def test_contact_allowed_false_blocks_outreach_export():
    from src.exports.google_sheets import export_google_sheets
    write_verified_starter_pack()
    export_google_sheets()
    all_contacts = read_csv(OUTPUTS_DIR / "football_contacts.csv")
    sheet_contacts = read_csv(OUTPUTS_DIR / "google_sheets_contacts.csv")
    blocked = [c for c in all_contacts if c.get("contact_allowed", "").lower() == "false"]
    for c in sheet_contacts:
        assert c.get("contact_allowed", "").lower() == "true"
    sample_blocked = [c for c in blocked if "sample" in c.get("organization_name", "").lower()]
    assert sample_blocked, "Expected sample row with contact_allowed=false"


def test_confidence_scoring_works():
    org = FootballOrganization(
        organization_name="Test University",
        source_url="https://example.edu/football",
        source_official=True,
        football_url="https://example.edu/football",
        last_verified_at="2026-01-01T00:00:00Z",
    )
    score = score_organization(org)
    assert score >= 50
    assert classify_confidence(score) in ("high", "medium", "low")


def test_manual_review_rows_include_attempted_url_and_reason():
    from src.types import ManualReviewRow
    row = ManualReviewRow(attempted_url="https://example.com", reason="robots_blocked")
    d = row.to_row()
    assert d["attempted_url"]
    assert d["reason"]


def test_duplicate_contacts_removed():
    c1 = FootballContact(contact_id="1", organization_id="o1", email="a@b.com", source_url="https://x.com")
    c2 = FootballContact(contact_id="2", organization_id="o1", email="a@b.com", source_url="https://x.com")
    result = dedupe_contacts([c1, c2])
    assert len(result) == 1


def test_google_sheets_export_generated():
    from src.exports.google_sheets import export_google_sheets
    write_verified_starter_pack()
    export_google_sheets()
    assert OUTPUTS_DIR.joinpath("google_sheets_contacts.csv").exists()
    assert OUTPUTS_DIR.joinpath("google_sheets_opportunities.csv").exists()


def test_nil_roster_export_generated():
    from src.exports.nil_roster import export_nil_roster
    write_verified_starter_pack()
    export_nil_roster()
    assert OUTPUTS_DIR.joinpath("nil_roster_school_directory.csv").exists()
    assert OUTPUTS_DIR.joinpath("nil_roster_football_contacts.csv").exists()


def test_search_enrichment_rejects_bad_domains():
    assert is_rejected_domain("https://www.spokeo.com/person")
    assert score_search_result("https://www.spokeo.com/x") == 0
    assert score_search_result("https://rolltide.com/sports/football", "Official") >= 50


def test_no_sending_functions_exist():
    tool_src = TOOL_ROOT / "src"
    forbidden = ("send_email", "send_sms", "smtplib", "twilio")
    for py_file in tool_src.rglob("*.py"):
        text = py_file.read_text(encoding="utf-8")
        for term in forbidden:
            assert term not in text, f"Forbidden {term} in {py_file}"


def test_public_policy_docs_exist():
    assert (DOCS_DIR / "PLAYER_OUTREACH_RULES.md").exists()
    assert (DOCS_DIR / "PUBLIC_USE_POLICY.md").exists()
    assert (DOCS_DIR / "CONTACT_DATA_SAFETY.md").exists()


def test_live_run_can_be_skipped_safely_if_network_unavailable(monkeypatch):
    """Live run should not crash tests when network is down."""
    from src import http_client

    def _fail_fetch(url, **kwargs):
        from src.http_client import FetchResult
        return FetchResult(url=url, error="network_unavailable")

    monkeypatch.setattr(http_client, "fetch_url", _fail_fetch)
    from src.pipeline import build_seeds
    result = build_seeds(scope="college", max_sources=2, delay=0)
    assert result.manual_reviews or result.organizations


def test_starter_pack_coverage_levels():
    orgs, contacts, opps = build_starter_pack()
    levels = {o.opportunity_level for o in orgs}
    required = {"college_fbs", "high_school", "flag_youth", "adult_recreational", "semi_pro", "international_federation"}
    assert required.issubset(levels)
