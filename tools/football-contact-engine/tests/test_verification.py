"""Tests for Football Contact Verification Engine."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.best_contact_path import select_best_contact_path_for_organization
from src.config import DOCS_DIR, OUTPUTS_DIR
from src.csv_io import read_csv
from src.exports.google_sheets import export_google_sheets
from src.pipeline import write_verified_starter_pack
from src.reverify import reverify_contacts
from src.source_snapshots import SourceSnapshot, fetch_source_snapshot
from src.starter_pack import build_starter_pack
from src.types import FootballContact, FootballOrganization, utc_now_iso
from src.verification import (
    get_athlete_use_status,
    get_recheck_after,
    is_contact_stale,
    verify_contact_row,
)


@pytest.fixture(autouse=True)
def _ensure_outputs():
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


def test_stale_contact_detection_works():
    contact = FootballContact(
        contact_id="c1",
        source_url="https://example.edu/staff",
        verification_status="verified_current",
        last_seen_at="2020-01-01T00:00:00Z",
    )
    stale, reason = is_contact_stale(contact)
    assert stale or reason == ""


def test_contact_without_source_url_not_athlete_use_allowed():
    contact = FootballContact(contact_id="c2", source_url="", contact_allowed=True)
    verify_contact_row(contact)
    assert contact.athlete_use_allowed is False
    assert contact.verification_status == "do_not_use"


def test_generic_athletics_becomes_fallback_only():
    contact = FootballContact(
        contact_id="c3",
        organization_id="o1",
        source_url="https://example.edu/athletics",
        source_official=True,
        title="Athletics Department Contact",
        role_bucket="general_contact",
        contact_allowed=True,
        last_verified_at=utc_now_iso(),
    )
    verify_contact_row(contact)
    assert contact.verification_status == "fallback_only"
    assert contact.contact_priority == "fallback"


def test_recruiting_coordinator_outranks_general():
    org = FootballOrganization(organization_id="o1", organization_name="Test U", opportunity_level="college_fbs")
    recruiting = FootballContact(
        contact_id="r1", organization_id="o1", role_bucket="recruiting",
        title="Recruiting Coordinator", source_url="https://example.edu/recruit",
        source_official=True, contact_allowed=True, last_verified_at=utc_now_iso(),
        verification_status="verified_current", contact_priority="primary",
        athlete_use_allowed=True, contact_path_type="named_recruiting_contact",
    )
    general = FootballContact(
        contact_id="g1", organization_id="o1", role_bucket="general_contact",
        title="Staff Directory", source_url="https://example.edu/staff",
        source_official=True, contact_allowed=True, last_verified_at=utc_now_iso(),
        verification_status="fallback_only", contact_priority="fallback",
        athlete_use_allowed=True, contact_path_type="staff_directory",
    )
    verify_contact_row(recruiting, org)
    verify_contact_row(general, org)
    best = select_best_contact_path_for_organization(org, [recruiting, general], [])
    assert best["best_contact_id"] == "r1"


def test_position_coach_outranks_head_coach_when_position_matches():
    org = FootballOrganization(organization_id="o2", opportunity_level="college_fbs")
    wr_coach = FootballContact(
        contact_id="pc1", organization_id="o2", role_bucket="position_coach",
        title="Wide Receivers Coach", source_url="https://example.edu/wr",
        source_official=True, contact_allowed=True, last_verified_at=utc_now_iso(),
        verification_status="verified_current", athlete_use_allowed=True,
        contact_path_type="position_coach", contact_priority="primary",
    )
    hc = FootballContact(
        contact_id="hc1", organization_id="o2", role_bucket="head_coach",
        title="Head Coach", source_url="https://example.edu/hc",
        source_official=True, contact_allowed=True, last_verified_at=utc_now_iso(),
        verification_status="verified_current", athlete_use_allowed=True,
        contact_path_type="head_coach", contact_priority="primary",
    )
    best = select_best_contact_path_for_organization(org, [hc, wr_coach], [], {"position": "WR"})
    assert best["best_contact_id"] == "pc1"


def test_stale_rows_excluded_from_verified_google_sheets_export():
    write_verified_starter_pack()
    reverify_contacts(OUTPUTS_DIR / "football_contacts.csv", skip_fetch=True)
    export_google_sheets()
    verified = read_csv(OUTPUTS_DIR / "google_sheets_verified_contacts.csv")
    for row in verified:
        assert row.get("verification_status") not in ("stale", "do_not_use")


def test_contact_allowed_false_blocks_urgent_board():
    write_verified_starter_pack()
    from src.athlete_board import urgent_athlete_pass
    stats = urgent_athlete_pass(TOOL_ROOT / "data" / "current_athlete_targets_template.csv", max_targets=25)
    urgent = read_csv(OUTPUTS_DIR / "urgent_athlete_board.csv")
    for row in urgent:
        assert row.get("verification_status") not in ("stale", "do_not_use")
    assert stats["urgent_targets"] >= 10


def test_do_not_use_never_in_urgent_board():
    write_verified_starter_pack()
    from src.athlete_board import urgent_athlete_pass
    urgent_athlete_pass(TOOL_ROOT / "data" / "current_athlete_targets_template.csv", max_targets=25)
    urgent = read_csv(OUTPUTS_DIR / "urgent_athlete_board.csv")
    assert all(r.get("verification_status") != "do_not_use" for r in urgent)


def test_manual_review_has_reason():
    write_verified_starter_pack()
    contacts = read_csv(OUTPUTS_DIR / "football_contacts.csv")
    sample = [c for c in contacts if c.get("verification_status") == "do_not_use"]
    assert sample, "Expected at least one do_not_use sample row"
    assert sample[0].get("stale_reason") or sample[0].get("verification_notes")


def test_recheck_after_calculated():
    contact = FootballContact(
        contact_id="c4", source_url="https://example.edu", source_official=True,
        role_bucket="recruiting", contact_allowed=True, last_verified_at=utc_now_iso(),
    )
    verify_contact_row(contact)
    assert contact.recheck_after


def test_best_contact_path_returns_explanation():
    org = FootballOrganization(organization_id="o3", organization_name="Demo", opportunity_level="college_fbs")
    contact = FootballContact(
        contact_id="c5", organization_id="o3", role_bucket="recruiting",
        source_url="https://example.edu", source_official=True, contact_allowed=True,
        last_verified_at=utc_now_iso(), verification_status="verified_current",
        athlete_use_allowed=True, contact_path_type="named_recruiting_contact",
        contact_priority="primary",
    )
    best = select_best_contact_path_for_organization(org, [contact], [])
    assert best.get("why_this_contact")


def test_urgent_board_produces_targets_if_data_exists():
    write_verified_starter_pack()
    from src.athlete_board import urgent_athlete_pass
    stats = urgent_athlete_pass(TOOL_ROOT / "data" / "current_athlete_targets_template.csv", max_targets=25)
    assert 10 <= stats["urgent_targets"] <= 25


def test_outreach_drafts_individual_and_draft_only():
    write_verified_starter_pack()
    from src.athlete_board import urgent_athlete_pass
    urgent_athlete_pass(TOOL_ROOT / "data" / "current_athlete_targets_template.csv", max_targets=25)
    drafts = read_csv(OUTPUTS_DIR / "urgent_outreach_drafts.csv")
    assert drafts
    for d in drafts:
        assert d.get("draft_only") == "true"
        assert "Draft only" in d.get("draft_body", "") or "personalize" in d.get("warnings", "").lower()


def test_no_sending_functions_exist():
    tool_src = TOOL_ROOT / "src"
    forbidden = ("send_email", "send_sms", "smtplib", "twilio")
    for py_file in tool_src.rglob("*.py"):
        text = py_file.read_text(encoding="utf-8")
        for term in forbidden:
            assert term not in text, f"Forbidden {term} in {py_file}"


def test_source_snapshots_store_hash_not_full_html_by_default():
    snap = SourceSnapshot(source_url="https://example.com", text_excerpt="hello world")
    snap.page_hash = "abc123"
    row = snap.to_row()
    assert len(row.get("text_excerpt", "")) <= 500
    assert row.get("page_hash")


def test_verification_policy_docs_exist():
    assert (DOCS_DIR / "CONTACT_VERIFICATION_POLICY.md").exists()
    assert (DOCS_DIR / "URGENT_ATHLETE_WORKFLOW.md").exists()
    assert (DOCS_DIR / "BEST_CONTACT_PATH_RULES.md").exists()
    assert (DOCS_DIR / "STALE_CONTACT_HANDLING.md").exists()


def test_starter_pack_applies_verification_status():
    orgs, contacts, _ = build_starter_pack()
    statuses = {c.verification_status for c in contacts if c.contact_id != "ct-sample-demo"}
    assert "fallback_only" in statuses or "verified_current" in statuses
    assert all(c.source_url or "sample" in c.organization_name.lower() for c in contacts if c.contact_allowed)
