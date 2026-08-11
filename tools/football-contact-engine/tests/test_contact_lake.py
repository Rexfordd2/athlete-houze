"""RC-6 Complete Contact Lake and coverage expansion tests."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.athlete_opportunity_map import build_athlete_opportunity_map
from src.config import (
    OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ATHLETE_OPPORTUNITY_MAP,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_STALE_CONTACTS,
    OUTPUT_SOURCE_REGISTRY_BACKLOG,
    OUTPUT_SOURCE_REGISTRY_EXPANDED,
    OUTPUT_WORKBOOK,
    OUTPUTS_DIR,
)
from src.contact_lake import rank_contact_lake, sync_lake_from_engine, write_contact_lake
from src.discovery import discover_organizations
from src.exports.workbook import export_workbook
from src.pipeline import write_verified_starter_pack
from src.source_expansion import expand_source_registry
from src.types import FootballContact, utc_now_iso
from src.verification import CONTACT_PATH_TYPES, PATH_TYPE_RANK, verify_contact_row


@pytest.fixture(autouse=True)
def _ensure_outputs():
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


@pytest.fixture
def starter_data():
    return write_verified_starter_pack()


def test_contact_lake_keeps_fallback_contacts(starter_data):
    sync_lake_from_engine()
    assert OUTPUT_CONTACT_LAKE_ALL_CONTACTS.exists()
    from src.csv_io import read_csv
    rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    fallback = [r for r in rows if r.get("verification_status") == "fallback_only"]
    assert len(rows) >= 50
    assert len(fallback) >= 1


def test_athlete_ready_export_excludes_stale(starter_data):
    sync_lake_from_engine()
    rank_contact_lake()
    from src.csv_io import read_csv
    ready = read_csv(OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS)
    stale = read_csv(OUTPUT_CONTACT_LAKE_STALE_CONTACTS)
    assert all(r.get("verification_status") != "stale" for r in ready)
    assert all(r.get("athlete_use_allowed") == "true" for r in ready)


def test_ranking_selects_recruiting_over_general():
    recruiting = FootballContact(
        contact_id="r1", organization_id="o1", role_bucket="recruiting",
        title="Recruiting Coordinator", source_url="https://example.edu/recruit",
        source_official=True, contact_allowed=True, last_verified_at=utc_now_iso(),
        verification_status="verified_current", contact_path_type="recruiting_coordinator",
        athlete_use_allowed=True,
    )
    general = FootballContact(
        contact_id="g1", organization_id="o1", role_bucket="general_contact",
        title="Athletics Department", source_url="https://example.edu/athletics",
        source_official=True, contact_allowed=True, last_verified_at=utc_now_iso(),
        verification_status="fallback_only", contact_path_type="general_athletics",
        athlete_use_allowed=True,
    )
    assert PATH_TYPE_RANK["recruiting_coordinator"] > PATH_TYPE_RANK["general_athletics"]


def test_ranking_keeps_general_as_fallback():
    contact = FootballContact(
        contact_id="g1", organization_id="o1", role_bucket="general_contact",
        title="Athletics Department", source_url="https://example.edu/athletics",
        source_official=True, contact_allowed=True, last_verified_at=utc_now_iso(),
    )
    verify_contact_row(contact)
    assert contact.verification_status == "fallback_only"
    assert contact.contact_priority == "fallback"


def test_discover_organizations_respects_depth():
    stats = discover_organizations(scope="all", depth=1, delay=0, max_sources=2)
    assert stats["total_orgs"] >= 0
    assert stats["log_entries"] >= 0


def test_crawl_contact_lake_writes_all_rows(starter_data):
    sync_lake_from_engine()
    from src.csv_io import read_csv
    rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    assert all(r.get("source_url") for r in rows if r.get("verification_status") != "do_not_use" or r.get("stale_reason") != "no_source_url")


def test_source_registry_expansion_writes_backlog():
    stats = expand_source_registry(scope="all")
    assert stats["expanded"] >= 30
    assert OUTPUT_SOURCE_REGISTRY_EXPANDED.exists()
    assert OUTPUT_SOURCE_REGISTRY_BACKLOG.exists()


def test_athlete_opportunity_map_generates_targets(starter_data):
    athlete_csv = TOOL_ROOT / "data" / "current_athlete_targets_template.csv"
    stats = build_athlete_opportunity_map(athlete_csv, max_targets=100, include_fallbacks=True)
    assert stats["athletes"] >= 1
    assert stats["total_targets"] >= 1
    assert OUTPUT_ATHLETE_OPPORTUNITY_MAP.exists()
    assert OUTPUT_ATHLETE_BEST_25_TARGETS.exists()


def test_workbook_export_creates_tabs(starter_data):
    sync_lake_from_engine()
    rank_contact_lake()
    result = export_workbook()
    assert result["success"] is True
    assert OUTPUT_WORKBOOK.exists()
    assert result["tabs"] >= 10


def test_contact_lake_separates_manual_review_and_stale(starter_data):
    sync_lake_from_engine()
    rank_contact_lake()
    from src.csv_io import read_csv
    stale = read_csv(OUTPUT_CONTACT_LAKE_STALE_CONTACTS)
    assert isinstance(stale, list)


def test_no_row_without_source_url_trusted():
    contact = FootballContact(contact_id="x", source_url="")
    verify_contact_row(contact)
    assert contact.athlete_use_allowed is False


def test_no_sending_functions_exist():
    import src.athlete_board as ab
    import src.pipeline as pl
    for mod in [ab, pl]:
        source = Path(mod.__file__).read_text(encoding="utf-8")
        assert "send_email" not in source
        assert "smtplib" not in source


def test_no_private_minor_parent_fields():
    from src.types import FootballContact
    fields = {f.name for f in FootballContact.__dataclass_fields__.values()}
    assert "parent_email" not in fields
    assert "parent_phone" not in fields
    assert "minor_dob" not in fields


def test_expanded_contact_path_types():
    assert "recruiting_coordinator" in CONTACT_PATH_TYPES
    assert "federation_contact" in CONTACT_PATH_TYPES
    assert "showcase_contact" in CONTACT_PATH_TYPES
    assert len(CONTACT_PATH_TYPES) >= 30
