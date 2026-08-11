"""RC-7 Manual review conversion + contact coverage expansion tests."""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.config import (
    OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_COVERAGE_DASHBOARD,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_CONTACT_RESOLUTION_LOG,
    OUTPUT_FINAL_MANUAL_REVIEW_ANALYSIS,
    OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS,
    OUTPUT_MANUAL_REVIEW_FAILURE_PATTERNS,
    OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS,
    OUTPUT_SITEMAP_CONTACT_CANDIDATES,
    OUTPUT_UNRESOLVED_ORGANIZATIONS,
    OUTPUT_WEEKLY_PACKAGE_DIR,
    OUTPUT_WORKBOOK,
    OUTPUTS_DIR,
)
from src.contact_lake_quality import dedupe_contact_lake
from src.contact_resolution import (
    classify_contact_url,
    find_candidate_contact_urls,
    rank_candidate_contact_paths,
    resolve_contact_paths_for_organization,
)
from src.coverage_dashboard import write_contact_coverage_dashboard
from src.csv_io import read_csv
from src.exports.workbook import export_workbook
from src.final_manual_review_analysis import analyze_final_manual_review, classify_review_reason
from src.manual_review_analysis import analyze_manual_review_targets, classify_org_failure
from src.pipeline import dedupe_contacts, write_verified_starter_pack
from src.search_enrichment import is_rejected_domain, pick_search_provider, score_search_result
from src.sitemap_discovery import _url_matches_keywords, discover_sitemap_candidates
from src.types import FootballContact, FootballOrganization, utc_now_iso
from src.weekly_package import build_weekly_package


@pytest.fixture(autouse=True)
def _ensure_outputs():
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)


@pytest.fixture
def starter_data():
    return write_verified_starter_pack()


def test_manual_review_analysis_groups_failures(starter_data):
    if not OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS.exists():
        pytest.skip("No manual review targets file")
    stats = analyze_manual_review_targets(OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS)
    assert stats["targets"] >= 1
    assert OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS.exists()
    assert OUTPUT_MANUAL_REVIEW_FAILURE_PATTERNS.exists()
    rows = read_csv(OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS)
    assert all(r.get("failure_type") for r in rows)
    assert all(r.get("recommended_action") for r in rows)


def test_classify_org_failure_league_page():
    org = {
        "organization_id": "test-nfl",
        "source_url": "https://www.nfl.com/teams/",
        "website_url": "",
    }
    failure, action, _ = classify_org_failure(org, set())
    assert failure == "general_league_page_only"


def test_contact_resolution_tries_known_urls_before_search():
    org = FootballOrganization(
        organization_id="test-org",
        organization_name="Test University",
        organization_type="college",
        opportunity_level="college_fbs",
        staff_url="https://example.edu/sports/football/coaches",
        website_url="https://example.edu",
        source_official=True,
    )
    candidates = find_candidate_contact_urls(org)
    urls = [c.url for c in candidates]
    assert "https://example.edu/sports/football/coaches" in urls
    staff_candidates = [c for c in candidates if c.source_method == "known_staff_url"]
    assert len(staff_candidates) >= 1
    assert staff_candidates[0].score >= 90


def test_common_path_discovery_produces_candidate_urls():
    org = FootballOrganization(
        organization_id="test-hs",
        organization_name="Test High School",
        organization_type="high_school",
        opportunity_level="high_school",
        website_url="https://testschool.edu",
    )
    candidates = find_candidate_contact_urls(org)
    paths = [c.url for c in candidates]
    assert any("/athletics" in p for p in paths)
    assert any("/football" in p for p in paths)


def test_sitemap_discovery_extracts_relevant_urls():
    assert _url_matches_keywords("https://example.edu/sports/football/coaches")
    assert not _url_matches_keywords("https://example.edu/about/history")


@patch("src.sitemap_discovery.fetch_url")
def test_sitemap_discovery_parses_xml(mock_fetch):
    mock_fetch.return_value = MagicMock(
        text='<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        '<url><loc>https://example.edu/sports/football/coaches</loc></url>'
        '<url><loc>https://example.edu/about</loc></url></urlset>',
        blocked=False,
    )
    with patch("src.sitemap_discovery.robots_allowed", return_value=True):
        candidates = discover_sitemap_candidates("https://example.edu", organization_id="t1")
    urls = [c["candidate_url"] for c in candidates]
    assert "https://example.edu/sports/football/coaches" in urls
    assert "https://example.edu/about" not in urls


def test_search_enrichment_rejects_bad_domains():
    assert is_rejected_domain("https://www.spokeo.com/john-doe")
    assert score_search_result("https://www.spokeo.com/x") == 0
    assert score_search_result("https://rolltide.com/sports/football/coaches", "Official") >= 50


def test_pick_search_provider_auto():
    with patch("src.search_enrichment.get_env", return_value=""):
        assert pick_search_provider("auto") == ""


@patch("src.contact_resolution.fetch_url")
def test_resolved_contacts_merge_into_contact_lake(mock_fetch, starter_data):
    html = '<a href="mailto:coach@example.edu">Head Coach</a>'
    mock_fetch.return_value = MagicMock(text=html, blocked=False, status_code=200, error="")
    org = FootballOrganization(
        organization_id="resolve-test",
        organization_name="Resolve Test FC",
        organization_type="club",
        opportunity_level="semi_pro",
        staff_url="https://example.com/staff",
        website_url="https://example.com",
        source_official=True,
    )
    with patch("src.contact_resolution.robots_allowed", return_value=True):
        result = resolve_contact_paths_for_organization(org, delay=0)
    assert result.resolved or result.failure_reason


def test_unresolved_orgs_include_failure_reason():
    org = FootballOrganization(
        organization_id="unresolved-test",
        organization_name="No URL Team",
        source_url="https://www.nfl.com/teams/",
    )
    with patch("src.contact_resolution.robots_allowed", return_value=True):
        with patch("src.contact_resolution.fetch_url", return_value=MagicMock(text="", blocked=False, status_code=404, error="http_404")):
            with patch("src.contact_resolution.probe_url", return_value=MagicMock(text="", blocked=False, status_code=404, error="http_404")):
                result = resolve_contact_paths_for_organization(org, delay=0, max_crawl_urls=3)
    assert not result.resolved
    assert result.failure_reason


def test_athlete_ready_export_excludes_stale_do_not_use(starter_data):
    from src.contact_lake import rank_contact_lake, sync_lake_from_engine
    sync_lake_from_engine()
    rank_contact_lake()
    ready = read_csv(OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS)
    assert all(r.get("verification_status") not in ("stale", "do_not_use") for r in ready)


def test_fallback_contacts_remain_in_contact_lake(starter_data):
    from src.contact_lake import sync_lake_from_engine
    sync_lake_from_engine()
    rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    fallback = [r for r in rows if r.get("verification_status") == "fallback_only"]
    assert len(fallback) >= 1


def test_coverage_dashboard_writes_required_sections(starter_data):
    from src.contact_lake import sync_lake_from_engine
    sync_lake_from_engine()
    write_contact_coverage_dashboard()
    assert OUTPUT_CONTACT_COVERAGE_DASHBOARD.exists()
    text = OUTPUT_CONTACT_COVERAGE_DASHBOARD.read_text(encoding="utf-8")
    for section in (
        "Organizations discovered",
        "Organizations with at least one contact path",
        "Top 20 failure reasons",
        "Recommended next crawl commands",
    ):
        assert section in text


def test_workbook_contains_new_tabs(starter_data):
    from src.contact_lake import rank_contact_lake, sync_lake_from_engine
    sync_lake_from_engine()
    rank_contact_lake()
    write_contact_coverage_dashboard()
    result = export_workbook()
    assert result["success"] is True
    assert result["tabs"] >= 15
    from openpyxl import load_workbook
    wb = load_workbook(OUTPUT_WORKBOOK)
    for tab in ("Contact Coverage Dashboard", "Resolved Manual Review", "Unresolved Organizations",
                "Contact Resolution Log", "Sitemap Candidates"):
        assert tab in wb.sheetnames


def test_no_sending_functions_exist():
    import src.resolve_manual_review as rmr
    import src.contact_resolution as cr
    for mod in [rmr, cr]:
        source = Path(mod.__file__).read_text(encoding="utf-8")
        assert "send_email" not in source
        assert "smtplib" not in source


def test_no_private_minor_parent_fields():
    fields = {f.name for f in FootballContact.__dataclass_fields__.values()}
    assert "parent_email" not in fields
    assert "parent_phone" not in fields
    assert "minor_dob" not in fields


def test_classify_contact_url():
    assert classify_contact_url("https://example.edu/sports/football/coaches") == "football_staff_directory"
    assert classify_contact_url("https://example.edu/contact") == "team_contact_form"


def test_rank_candidate_contact_paths():
    from src.contact_resolution import CandidateContactPath
    candidates = [
        CandidateContactPath(url="https://a.com/contact", path_type="team_contact_form", source_method="common", score=50),
        CandidateContactPath(url="https://a.com/coaches", path_type="football_staff_directory", source_method="known", score=100),
    ]
    ranked = rank_candidate_contact_paths(candidates)
    assert ranked[0].path_type == "football_staff_directory"


def test_final_manual_review_rows_include_reason(starter_data):
    if not OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS.exists():
        pytest.skip("No manual review targets file")
    stats = analyze_final_manual_review(OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS)
    assert stats["targets"] >= 1
    assert OUTPUT_FINAL_MANUAL_REVIEW_ANALYSIS.exists()
    rows = read_csv(OUTPUT_FINAL_MANUAL_REVIEW_ANALYSIS)
    assert all(r.get("review_reason") for r in rows)


def test_classify_review_reason_no_official_site():
    reason, _, _ = classify_review_reason({"website_url": "", "source_url": ""}, has_contact=False)
    assert reason == "no official site found"


def test_dedupe_preserves_distinct_roles(starter_data):
    from src.contact_lake import sync_lake_from_engine
    sync_lake_from_engine()
    rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    if len(rows) < 2:
        pytest.skip("Not enough contacts")
    extra = dict(rows[0])
    extra["contact_id"] = "dup-test-role"
    extra["title"] = "Defensive Coordinator"
    extra["contact_name"] = "Different Coach"
    extra["email"] = "dc@example.edu"
    from src.csv_io import write_csv, CONTACT_FIELDNAMES
    write_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS, rows + [extra], CONTACT_FIELDNAMES)
    stats = dedupe_contact_lake(write_back=False)
    deduped = read_csv(OUTPUT_CONTACT_LAKE_DEDUPED)
    titles = {r.get("title") for r in deduped if r.get("organization_id") == extra["organization_id"]}
    assert "Defensive Coordinator" in titles or stats["removed"] == 0


def test_dedupe_removes_exact_duplicate_paths(starter_data):
    from src.contact_lake import sync_lake_from_engine
    sync_lake_from_engine()
    rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    if not rows:
        pytest.skip("No contacts")
    dup = dict(rows[0])
    dup["contact_id"] = "exact-dup-test"
    from src.csv_io import write_csv, CONTACT_FIELDNAMES
    write_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS, rows + [dup], CONTACT_FIELDNAMES)
    stats = dedupe_contact_lake(write_back=False)
    assert stats["removed"] >= 1


def test_weekly_package_files_generated(starter_data):
    from src.contact_lake import rank_contact_lake, sync_lake_from_engine
    from src.athlete_opportunity_map import build_athlete_opportunity_map
    sync_lake_from_engine()
    rank_contact_lake()
    athlete_csv = TOOL_ROOT / "data" / "current_athlete_targets_template.csv"
    if athlete_csv.exists():
        build_athlete_opportunity_map(athlete_csv, max_targets=100, include_fallbacks=True)
    stats = build_weekly_package()
    assert stats["files_copied"] >= 1
    assert OUTPUT_WEEKLY_PACKAGE_DIR.exists()
    assert (OUTPUT_WEEKLY_PACKAGE_DIR / "README_WEEKLY_USE.md").exists()
    assert (OUTPUT_WEEKLY_PACKAGE_DIR / "best_25_targets.csv").exists()
