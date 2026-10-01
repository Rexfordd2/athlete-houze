"""RC-8: Organization hydration + athlete target expansion tests."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.athlete_opportunity_map import build_athlete_opportunity_map
from src.athlete_target_expansion import EXPANSION_TIERS, _classify_expansion_tier
from src.config import (
    OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED,
    OUTPUT_ORGANIZATION_HYDRATION_REPORT,
    OUTPUT_TARGET_EXPANSION_REPORT,
    OUTPUT_WEEKLY_PACKAGE_DIR,
    OUTPUTS_DIR,
)
from src.contact_lake import rank_contact_lake
from src.csv_io import CONTACT_FIELDNAMES, ORG_FIELDNAMES, read_csv, write_csv
from src.organization_hydration import hydrate_organizations_from_contact_lake
from src.output_protection import count_csv_rows
from src.pipeline import write_verified_starter_pack
from src.types import FootballOrganization
from src.weekly_package import build_weekly_package


@pytest.fixture(autouse=True)
def _ensure_outputs():
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


def _unique_org_ids(contacts: list[dict[str, str]]) -> set[str]:
    return {r.get("organization_id", "").strip() for r in contacts if r.get("organization_id")}


def test_organization_hydration_creates_rows_from_contact_lake():
    write_verified_starter_pack(force_overwrite=True)
    contacts = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    if len(contacts) < 10:
        pytest.skip("Need contact lake data")
    before_orgs = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)
    stats = hydrate_organizations_from_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    after = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)
    assert stats["unique_org_ids"] >= 1
    assert after >= stats["unique_org_ids"]
    assert OUTPUT_ORGANIZATION_HYDRATION_REPORT.exists()
    assert OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED.exists()
    assert len(read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)) == len(contacts)


def test_organization_hydration_preserves_richer_original_rows():
    write_verified_starter_pack(force_overwrite=True)
    registry = read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)
    if not registry:
        pytest.skip("No registry")
    sample = dict(registry[0])
    sample["notes"] = "RC-8 preserve richer registry row"
    sample["confidence"] = "95"
    sample["hydration_method"] = "original_registry"
    write_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS, [sample] + registry[1:], ORG_FIELDNAMES + ["hydration_method"])

    hydrate_organizations_from_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    merged = read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)
    preserved = next(r for r in merged if r.get("organization_id") == sample["organization_id"])
    assert "RC-8 preserve richer registry row" in preserved.get("notes", "")
    assert int(preserved.get("confidence") or 0) >= 95


def test_best_contact_paths_use_hydrated_organization_table():
    write_verified_starter_pack(force_overwrite=True)
    hydrate_organizations_from_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    stats = rank_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    paths = read_csv(OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS)
    contacts = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    unique_orgs = len(_unique_org_ids(contacts))
    assert stats["best_paths"] >= unique_orgs
    assert len(paths) >= unique_orgs


def test_best_contact_path_count_covers_unique_org_ids():
    write_verified_starter_pack(force_overwrite=True)
    hydrate_organizations_from_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    rank_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    contacts = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    paths = read_csv(OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS)
    unique_orgs = _unique_org_ids(contacts)
    path_org_ids = {p.get("organization_id") for p in paths}
    assert unique_orgs.issubset(path_org_ids)


def test_target_expansion_produces_expansion_tier_and_fit_reason():
    write_verified_starter_pack(force_overwrite=True)
    hydrate_organizations_from_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    rank_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    athlete_csv = TOOL_ROOT / "data" / "current_athlete_targets_template.csv"
    stats = build_athlete_opportunity_map(athlete_csv, max_targets=100, include_fallbacks=True)
    rows = read_csv(OUTPUT_ATHLETE_BEST_25_TARGETS) + read_csv(OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS)
    if not rows:
        pytest.skip("No targets generated")
    assert all(r.get("expansion_tier") for r in rows)
    assert all(r.get("fit_reason") for r in rows)
    assert stats["total_targets"] == len(rows)


def test_target_expansion_attempts_multiple_tiers():
    athlete = {
        "desired_levels": "college_fbs,college_fcs,juco",
        "states_regions": "TX,LA",
        "country_preference": "US",
        "football_type": "tackle",
        "current_level": "high_school",
        "grad_year": "2027",
    }
    exact_org = FootballOrganization(
        organization_id="o1", opportunity_level="college_fbs", state_province="TX",
        country="US", football_type="tackle",
    )
    nearby_org = FootballOrganization(
        organization_id="o2", opportunity_level="college_fcs", state_province="OK",
        country="US", football_type="tackle",
    )
    national_org = FootballOrganization(
        organization_id="o3", opportunity_level="college_fbs", state_province="CA",
        country="US", football_type="tackle",
    )
    # Same-family adjacent (d2) — not an unconstrained flag/pro alternative.
    adjacent_org = FootballOrganization(
        organization_id="o4", opportunity_level="college_d2", state_province="TX",
        country="US", football_type="tackle",
    )
    nfl_org = FootballOrganization(
        organization_id="o5", opportunity_level="NFL", state_province="NY",
        country="US", football_type="tackle", confidence="100",
    )
    tiers = {
        _classify_expansion_tier(exact_org, athlete, is_fallback=False)[0],
        _classify_expansion_tier(nearby_org, athlete, is_fallback=False)[0],
        _classify_expansion_tier(national_org, athlete, is_fallback=False)[0],
        _classify_expansion_tier(adjacent_org, athlete, is_fallback=False)[0],
    }
    assert "exact_match" in tiers
    assert tiers & {"nearby_fit", "national_fit", "adjacent_level"}
    nfl_tier = _classify_expansion_tier(nfl_org, athlete, is_fallback=False)[0]
    assert nfl_tier == "fallback_research"


def test_target_board_does_not_claim_fallback_as_ideal():
    write_verified_starter_pack(force_overwrite=True)
    hydrate_organizations_from_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    rank_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    athlete_csv = TOOL_ROOT / "data" / "current_athlete_targets_template.csv"
    build_athlete_opportunity_map(athlete_csv, max_targets=100, include_fallbacks=True)
    rows = read_csv(OUTPUT_ATHLETE_BEST_25_TARGETS) + read_csv(OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS)
    fallbacks = [r for r in rows if r.get("is_fallback") == "true"]
    for row in fallbacks:
        combined = (row.get("warnings", "") + row.get("risk_warning", "") + row.get("fit_reason", "")).lower()
        assert "fallback" in combined or row.get("expansion_tier") == "fallback_research"


def test_weekly_package_includes_target_expansion_report():
    write_verified_starter_pack(force_overwrite=True)
    hydrate_organizations_from_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    rank_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    athlete_csv = TOOL_ROOT / "data" / "current_athlete_targets_template.csv"
    build_athlete_opportunity_map(athlete_csv, max_targets=100, include_fallbacks=True)
    build_weekly_package()
    assert (OUTPUT_WEEKLY_PACKAGE_DIR / "target_expansion_report.md").exists()
    assert OUTPUT_TARGET_EXPANSION_REPORT.exists()


def test_starter_pack_cannot_overwrite_expanded_lake_without_force():
    from src.pipeline import write_verified_starter_pack as wsp
    base = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) or read_csv(OUTPUTS_DIR / "football_contacts.csv")
    if not base:
        pytest.skip("No contacts")
    expanded = []
    for i in range(120):
        row = dict(base[i % len(base)])
        row["contact_id"] = f"rc8-test-{i}"
        expanded.append(row)
    write_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS, expanded, CONTACT_FIELDNAMES)
    before = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    wsp(force_overwrite=False)
    after = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    assert after == before


def test_no_sending_functions_exist():
    src_dir = TOOL_ROOT / "src"
    banned = ("send_email", "smtplib", "twilio")
    for py in src_dir.rglob("*.py"):
        text = py.read_text(encoding="utf-8")
        for term in banned:
            assert term not in text, f"{py.name} contains {term}"


def test_no_private_minor_parent_fields_in_schemas():
    from src.csv_io import CONTACT_FIELDNAMES, CURRENT_ATHLETE_TARGET_FIELDS
    banned = ("parent_email", "parent_phone", "minor_email", "guardian_phone")
    for field in CONTACT_FIELDNAMES + CURRENT_ATHLETE_TARGET_FIELDS:
        assert not any(b in field for b in banned)


def test_athlete_templates_exist_without_pii():
    templates_dir = TOOL_ROOT / "data" / "athletes"
    expected = (
        "template_high_school_recruit.csv",
        "template_unsigned_senior.csv",
        "template_juco_transfer.csv",
        "template_post_college_player.csv",
        "template_flag_football_player.csv",
        "template_international_pathway.csv",
    )
    for name in expected:
        path = templates_dir / name
        assert path.exists(), name
        text = path.read_text(encoding="utf-8").lower()
        assert "@" not in text or "example" in text
        assert "parent_email" not in text


def test_expansion_tier_order_is_documented():
    assert EXPANSION_TIERS[0] == "exact_match"
    assert "fallback_research" in EXPANSION_TIERS
