"""RC-7C: Contact lake restore, overwrite protection, and output counts."""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import patch

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.config import (
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_MANUAL_REVIEW_BLOCKERS,
    OUTPUT_RESTORE_AUDIT,
    OUTPUT_STARTER_PACK_CONTACTS,
    OUTPUT_WEEKLY_PACKAGE_DIR,
    OUTPUTS_DIR,
)
from src.contact_lake import rank_contact_lake, sync_lake_from_engine
from src.contact_lake_restore import generate_restore_audit, write_manual_review_blockers
from src.csv_io import CONTACT_FIELDNAMES, read_csv, write_csv
from src.output_counts import write_output_counts
from src.output_protection import count_csv_rows, is_expanded_contact_lake
from src.pipeline import write_verified_starter_pack


@pytest.fixture(autouse=True)
def _ensure_outputs():
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


def _write_expanded_lake(rows: int = 120) -> None:
    base = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) or read_csv(OUTPUTS_DIR / "football_contacts.csv")
    if not base:
        pytest.skip("No starter contacts to expand")
    expanded = []
    for i in range(rows):
        row = dict(base[i % len(base)])
        row["contact_id"] = f"restore-test-{i}"
        row["email"] = f"coach{i}@example.edu" if i % 3 == 0 else ""
        expanded.append(row)
    write_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS, expanded, CONTACT_FIELDNAMES)
    write_csv(OUTPUT_CONTACT_LAKE_DEDUPED, expanded, CONTACT_FIELDNAMES)


def test_starter_pack_does_not_overwrite_expanded_lake_without_force():
    _write_expanded_lake(120)
    before = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    write_verified_starter_pack(force_overwrite=False)
    after = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    assert after == before
    assert count_csv_rows(OUTPUT_STARTER_PACK_CONTACTS) >= 50


def test_starter_pack_can_force_overwrite_expanded_lake():
    _write_expanded_lake(120)
    write_verified_starter_pack(force_overwrite=True)
    assert count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) <= 60


def test_output_counts_command_writes_files():
    stats = write_output_counts()
    assert (OUTPUTS_DIR / "output_counts.json").exists()
    assert (OUTPUTS_DIR / "output_counts.md").exists()
    assert "contact_lake_all_contacts.csv" in stats


def test_restore_audit_is_generated():
    stats = generate_restore_audit()
    assert OUTPUT_RESTORE_AUDIT.exists()
    text = OUTPUT_RESTORE_AUDIT.read_text(encoding="utf-8")
    assert "Candidate files scanned" in text
    assert stats["candidates"] >= 1


def test_weekly_package_contains_required_files():
    from src.athlete_opportunity_map import build_athlete_opportunity_map
    from src.weekly_package import build_weekly_package

    sync_lake_from_engine()
    rank_contact_lake()
    athlete_csv = TOOL_ROOT / "data" / "current_athlete_targets_template.csv"
    if athlete_csv.exists():
        build_athlete_opportunity_map(athlete_csv, max_targets=100, include_fallbacks=True)
    build_weekly_package()
    required = (
        "best_25_targets.csv",
        "additional_75_targets.csv",
        "outreach_drafts.csv",
        "missing_proof.csv",
        "pathway_summary.csv",
        "parent_coach_summary.csv",
        "manual_review_targets.csv",
        "verified_contacts_reference.csv",
        "README_WEEKLY_USE.md",
    )
    for name in required:
        assert (OUTPUT_WEEKLY_PACKAGE_DIR / name).exists(), name


def test_athlete_board_uses_contact_lake():
    from src.athlete_opportunity_map import build_athlete_opportunity_map
    from src.config import OUTPUT_ENGINE_PROGRAM_UNIVERSE, PROGRAM_REGISTRY_DIR

    sync_lake_from_engine()
    rank_contact_lake()
    athlete_csv = TOOL_ROOT / "data" / "current_athlete_targets_template.csv"
    if not athlete_csv.exists():
        pytest.skip("No athlete template")
    stats = build_athlete_opportunity_map(athlete_csv, max_targets=100, include_fallbacks=True)
    assert stats["total_targets"] >= 1
    targets = read_csv(OUTPUTS_DIR / "athlete_best_25_targets.csv")
    assert targets

    registry_path = OUTPUT_ENGINE_PROGRAM_UNIVERSE
    if not registry_path.exists():
        registry_path = PROGRAM_REGISTRY_DIR / "canonical" / "engine_program_universe.csv"
    if registry_path.exists():
        # Program registry is the candidate universe; contact lake enriches but
        # does not gate program existence.
        registry_ids = {r.get("organization_id") for r in read_csv(registry_path)}
        assert all(t.get("organization_id") in registry_ids for t in targets)
    else:
        lake_ids = {r.get("organization_id") for r in read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)}
        assert all(t.get("organization_id") in lake_ids for t in targets)


def test_stale_do_not_use_excluded_from_athlete_ready():
    sync_lake_from_engine()
    rank_contact_lake()
    ready = read_csv(OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS)
    assert all(r.get("verification_status") not in ("stale", "do_not_use") for r in ready)


def test_fallback_contacts_remain_labeled():
    sync_lake_from_engine()
    rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    fallback = [r for r in rows if r.get("verification_status") == "fallback_only"]
    assert len(fallback) >= 1


def test_no_sending_functions_exist():
    import src.resolve_manual_review as rmr
    import src.contact_resolution as cr

    for mod in [rmr, cr]:
        source = Path(mod.__file__).read_text(encoding="utf-8")
        assert "send_email" not in source
        assert "smtplib" not in source


def test_no_private_minor_parent_fields():
    from src.types import FootballContact

    fields = {f.name for f in FootballContact.__dataclass_fields__.values()}
    assert "parent_email" not in fields
    assert "parent_phone" not in fields
    assert "minor_dob" not in fields


def test_manual_review_blockers_written():
    stats = write_manual_review_blockers()
    assert OUTPUT_MANUAL_REVIEW_BLOCKERS.exists()
    text = OUTPUT_MANUAL_REVIEW_BLOCKERS.read_text(encoding="utf-8")
    assert "robots blocked" in text
    assert stats["unresolved"] >= 1


def test_is_expanded_contact_lake_threshold():
    assert is_expanded_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) is False or count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) > 100
