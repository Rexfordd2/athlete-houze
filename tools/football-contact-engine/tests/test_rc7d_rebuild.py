"""RC-7D: Rebuild contact lake from discovery metadata + loss prevention tests."""

from __future__ import annotations

import sys
import zipfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.config import (
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_COUNTS_JSON,
    OUTPUT_COUNTS_MD,
    OUTPUT_REBUILD_CHECKPOINTS_DIR,
    OUTPUT_REBUILD_LOG,
    OUTPUT_REBUILD_SEEDS,
    OUTPUT_REBUILD_WORKING,
    OUTPUT_WORKBOOK,
    OUTPUTS_DIR,
)
from src.contact_lake_merge import merge_rebuilt_contact_lake
from src.contact_lake_quality import dedupe_contact_lake
from src.contact_lake_rebuild import rebuild_contact_lake_from_metadata
from src.csv_io import CONTACT_FIELDNAMES, read_csv, write_csv
from src.exports.workbook import export_workbook
from src.output_counts import write_output_counts
from src.output_protection import (
    backup_contact_lake,
    count_csv_rows,
    restore_contact_lake_from_backup,
)
from src.pipeline import write_verified_starter_pack
from src.rebuild_seeds import build_rebuild_seeds


@pytest.fixture(autouse=True)
def _ensure_outputs():
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


def test_rebuild_seed_file_created_from_discovery_metadata():
    stats = build_rebuild_seeds()
    assert OUTPUT_REBUILD_SEEDS.exists()
    assert stats["normalized_seeds"] >= 100
    rows = read_csv(OUTPUT_REBUILD_SEEDS)
    assert rows
    assert "candidate_url" in rows[0]
    assert "crawl_priority" in rows[0]


def test_rebuild_writes_incremental_working_csv():
    build_rebuild_seeds()
    stats = rebuild_contact_lake_from_metadata(
        batch_size=10,
        delay=0,
        skip_fetch=True,
        resume=False,
    )
    assert OUTPUT_REBUILD_WORKING.exists()
    assert stats["working_contacts"] >= 10
    assert count_csv_rows(OUTPUT_REBUILD_WORKING) >= 10


def test_rebuild_writes_checkpoints():
    build_rebuild_seeds()
    rebuild_contact_lake_from_metadata(batch_size=5, delay=0, skip_fetch=True, resume=False)
    checkpoints = list(OUTPUT_REBUILD_CHECKPOINTS_DIR.glob("contact_lake_rebuild_batch_*.csv"))
    assert len(checkpoints) >= 2
    assert OUTPUT_REBUILD_LOG.exists()


def test_rebuild_merge_dedupes_exact_duplicates():
    row = {
        "contact_id": "dup-1",
        "organization_id": "org-a",
        "organization_name": "Org A",
        "contact_name": "Coach Smith",
        "title": "Head Coach",
        "email": "coach@example.edu",
        "source_url": "https://example.edu/coaches",
        "source_domain": "example.edu",
        "contact_path_type": "football_staff",
        "verification_status": "fallback_only",
        "athlete_use_allowed": "false",
    }
    dup = dict(row)
    dup["contact_id"] = "dup-2"
    write_csv(OUTPUT_REBUILD_WORKING, [row, dup], CONTACT_FIELDNAMES)
    stats = merge_rebuilt_contact_lake()
    assert stats["removed"] >= 1


def test_rebuild_merge_preserves_distinct_roles():
    rows = [
        {
            "contact_id": "role-1",
            "organization_id": "org-b",
            "organization_name": "Org B",
            "contact_name": "Coach A",
            "title": "Head Coach",
            "email": "a@example.edu",
            "source_url": "https://example.edu/coaches",
            "source_domain": "example.edu",
            "contact_path_type": "football_staff",
            "verification_status": "fallback_only",
            "athlete_use_allowed": "false",
        },
        {
            "contact_id": "role-2",
            "organization_id": "org-b",
            "organization_name": "Org B",
            "contact_name": "Coach B",
            "title": "Recruiting Coordinator",
            "email": "b@example.edu",
            "source_url": "https://example.edu/recruiting",
            "source_domain": "example.edu",
            "contact_path_type": "recruiting_questionnaire",
            "verification_status": "fallback_only",
            "athlete_use_allowed": "false",
        },
    ]
    write_csv(OUTPUT_REBUILD_WORKING, rows, CONTACT_FIELDNAMES)
    stats = merge_rebuilt_contact_lake()
    deduped = read_csv(OUTPUT_CONTACT_LAKE_DEDUPED)
    org_b = [r for r in deduped if r.get("organization_id") == "org-b"]
    titles = {r.get("title") for r in org_b}
    assert "Head Coach" in titles
    assert "Recruiting Coordinator" in titles


def test_starter_pack_does_not_overwrite_expanded_lake_without_force():
    base = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) or []
    if not base:
        pytest.skip("No starter contacts")
    expanded = []
    for i in range(120):
        row = dict(base[i % len(base)])
        row["contact_id"] = f"rc7d-test-{i}"
        expanded.append(row)
    write_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS, expanded, CONTACT_FIELDNAMES)
    before = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    write_verified_starter_pack(force_overwrite=False)
    after = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    assert after == before


def test_backup_contact_lake_creates_zip():
    zip_path = backup_contact_lake()
    assert zip_path.exists()
    with zipfile.ZipFile(zip_path) as zf:
        names = zf.namelist()
    assert any("contact_lake_all_contacts.csv" in n for n in names)


def test_restore_contact_lake_requires_confirm_restore():
    zip_path = backup_contact_lake()
    result = restore_contact_lake_from_backup(zip_path, confirm_restore=False)
    assert result["restored"] is False
    assert result["reason"] == "confirmation_required"


def test_output_counts_writes_md_json_with_checkpoints():
    stats = write_output_counts()
    assert OUTPUT_COUNTS_JSON.exists()
    assert OUTPUT_COUNTS_MD.exists()
    assert "checkpoints_count" in stats
    assert "latest_backup_path" in stats


def test_workbook_includes_rebuild_and_checkpoint_tabs():
    export_workbook()
    from openpyxl import load_workbook
    wb = load_workbook(OUTPUT_WORKBOOK, read_only=True)
    assert "Rebuild Log" in wb.sheetnames
    assert "Checkpoints" in wb.sheetnames
    wb.close()
