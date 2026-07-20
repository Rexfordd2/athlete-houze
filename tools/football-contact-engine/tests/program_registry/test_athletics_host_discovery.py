"""Tests for athletics-host discovery and soft-404 fixtures (no live network)."""

from __future__ import annotations

import sys
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(TOOL_ROOT))

from src.program_registry.athletics_host_discovery import (
    classify_platform,
    discover_athletics_host_from_institution_html,
    identity_evidence_for,
    looks_like_generic_athletics_homepage,
    score_athletics_candidate,
)
from src.program_registry.contact_path_enrichment import (
    classify_questionnaire_page,
    classify_staff_page,
    is_generic_athletics_fallback,
    is_root_redirect,
    is_soft_404,
    select_enrichment_batch,
    BATCH_002_TIER_FLOORS,
)
from src.program_registry.model import FootballProgram, SUPPORTED_CANONICAL_LEVELS


def _prog(**kwargs) -> FootballProgram:
    base = dict(
        program_id="p1",
        canonical_institution_name="Example University",
        canonical_level="college_d2",
        program_status="active",
        state_province="CA",
        athletics_url="https://athletics.example.edu",
        contact_readiness="verified_athletics_page",
        primary_source_url="https://ncaa.org",
        source_last_checked_at="t",
    )
    base.update(kwargs)
    return FootballProgram(**base)


def test_malformed_path_join_rejected():
    from src.program_registry.contact_path_enrichment import (
        athletics_probe_base,
        is_malformed_path_join,
        classify_questionnaire_page,
    )

    bad = "https://www.eastms.edu/athletics/index.html/sports/fball/recruit"
    assert is_malformed_path_join(bad)
    ok, reason = classify_questionnaire_page(
        "East Mississippi Athletics",
        "<html><form>site search</form>athletics</html>",
        bad,
    )
    assert not ok
    assert "malformed" in reason or "soft200" in reason or "recruit" in reason
    base = athletics_probe_base("https://www.eastms.edu/athletics/index.html")
    assert base.endswith("/athletics/")
    assert ".html" not in base


def test_soft_404_fixture_200_not_found_title():
    assert is_soft_404(
        "https://ahcbulldogs.com/sports/football",
        "<title>Not Found - The Official Home of Allan Hancock College Athletics</title>",
        200,
    )


def test_soft_404_empty_challenge_body():
    assert is_soft_404("https://butteroadrunners.com/sports/fball", "", 202)


def test_root_redirect_fixture():
    assert is_root_redirect(
        "https://example.com/sports/football/coaches",
        "https://example.com/landing/index",
    )
    assert not is_root_redirect(
        "https://example.com/sports/football/coaches",
        "https://example.com/sports/football/coaches/index",
    )


def test_generic_athletics_fallback_fixture():
    assert is_generic_athletics_fallback(
        "https://example.com/sports/football/coaches",
        "https://example.com/landing/index",
        "<html><title>Official Athletics Website</title></html>",
        "Official Athletics Website",
        expected_kind="staff",
    )
    assert looks_like_generic_athletics_homepage(
        "https://example.com/landing/index",
        "<html></html>",
        "The Official Home of Example Athletics",
    )


def test_expired_questionnaire_fixture():
    ok, reason = classify_questionnaire_page(
        "Recruiting Questionnaire Expired",
        "<html><form>football recruit expired</form></html>",
        "https://athletics.example.edu/sports/fball/recruit",
    )
    assert not ok
    assert "dead" in reason or "placeholder" in reason


def test_dead_staff_directory_route_fixture():
    ok, reason = classify_staff_page(
        "Page Not Found (404) - Example",
        "<html>not found</html>",
        "https://athletics.example.edu/404-1.aspx?url=/coaches",
    )
    assert not ok


def test_wrong_institution_on_shared_platform():
    ok, evidence = identity_evidence_for(
        "Allan Hancock College",
        "<html><title>Blinn College Athletics</title>Blinn Buccaneers football</html>",
        "https://buccaneersports.com/sports/football",
        "Blinn College Athletics",
    )
    assert not ok
    assert "identity" in evidence or "wrong" in evidence or "weak" in evidence


def test_identity_accepts_matching_institution():
    ok, evidence = identity_evidence_for(
        "Allan Hancock",
        "<html><title>Allan Hancock College Athletics</title>football coaches</html>",
        "https://ahcbulldogs.com/sports/fball/coaches",
        "Football - Allan Hancock College",
    )
    assert ok
    assert "match" in evidence


def test_staff_rejects_athletics_homepage():
    ok, reason = classify_staff_page(
        "The Official Home of Example Athletics",
        "<html>welcome to athletics</html>",
        "https://exampleathletics.com/landing/index",
    )
    assert not ok
    assert "homepage" in reason or "staff" in reason


def test_discover_athletics_host_from_institution_nav():
    html = """
    <html><title>Allan Hancock College</title>
    <a href="https://ahcbulldogs.com/landing/index">Athletics</a>
    <a href="https://www.ncsa.com/school/hancock">NCSA</a>
    </html>
    """

    def fetch_candidate(url: str):
        if "ahcbulldogs" in url:
            return (
                True,
                "https://ahcbulldogs.com/landing/index",
                "<html><title>The Official Home of Allan Hancock College Athletics</title>"
                "football sports</html>",
                200,
                f"{url}->https://ahcbulldogs.com/landing/index",
            )
        return False, "", "", 0, ""

    result = discover_athletics_host_from_institution_html(
        institution_name="Allan Hancock",
        institution_url="https://www.hancockcollege.edu",
        html=html,
        final_url="https://www.hancockcollege.edu/",
        fetch_candidate=fetch_candidate,
    )
    assert "ahcbulldogs.com" in result.athletics_host_url
    assert result.platform_type in {"sidearm", "other_official", "unknown"}
    assert "institution" in result.discovery_source


def test_score_prefers_external_athletics_brand():
    assert score_athletics_candidate(
        "https://ahcbulldogs.com/landing/index",
        "Athletics",
        "https://www.hancockcollege.edu",
    ) > score_athletics_candidate(
        "https://www.hancockcollege.edu/essentials/transportation.php",
        "Transportation",
        "https://www.hancockcollege.edu",
    )


def test_classify_platform_sidearm_and_presto():
    assert classify_platform("https://ahcbulldogs.com/landing/index", "sidearm sports") == "sidearm"
    assert classify_platform("https://school.prestosports.com/sports/fball", "") == "prestosports"


def test_batch_002_tier_floors_and_reprocess():
    programs = []
    for i, level in enumerate(SUPPORTED_CANONICAL_LEVELS):
        for n in range(50):
            programs.append(
                _prog(
                    program_id=f"{level}-{n}",
                    canonical_level=level,
                    state_province="CA" if level == "cccaa" else ("TX" if n % 2 == 0 else "NY"),
                    athletics_url=f"https://ath{level}{n}.example.edu",
                    contact_readiness="needs_contact_enrichment",
                )
            )
    # Mark many CCCAA as previously processed — floors should still fill via reprocess.
    prior = {f"cccaa-{n}" for n in range(45)}
    selected = select_enrichment_batch(
        programs,
        best_ids=set(),
        limit=150,
        tier_floors=BATCH_002_TIER_FLOORS,
        previously_processed_ids=prior,
        prefer_unprocessed=True,
        batch="002",
    )
    counts = {}
    for p, _ in selected:
        counts[p.canonical_level] = counts.get(p.canonical_level, 0) + 1
    assert counts.get("naia", 0) >= 40
    assert counts.get("juco", 0) >= 30
    assert counts.get("cccaa", 0) >= 40
    assert counts.get("college_fcs", 0) >= 15
    assert counts.get("college_d2", 0) >= 10
    assert counts.get("college_d3", 0) >= 10
    assert counts.get("college_fbs", 0) >= 5
    assert len(selected) == 150
    # Prefer unprocessed CCCAA first (cccaa-45..49 exist outside prior).
    cccaa_ids = [p.program_id for p, _ in selected if p.canonical_level == "cccaa"]
    assert any(pid not in prior for pid in cccaa_ids)
