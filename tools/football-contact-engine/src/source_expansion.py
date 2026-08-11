"""Source registry expansion for exhaustive football pathway coverage."""

from __future__ import annotations

from .config import (
    OUTPUT_SOURCE_REGISTRY_BACKLOG,
    OUTPUT_SOURCE_REGISTRY_EXPANDED,
    OUTPUT_SOURCE_REGISTRY_MANUAL_REVIEW,
    SOURCE_REGISTRY_PATH,
    ensure_dirs,
)
from .csv_io import EXPANDED_SOURCE_REGISTRY_FIELDNAMES, read_csv, write_csv
from .registry import DEFAULT_SOURCES, build_source_registry

COVERAGE_TARGETS = [
    {"category": "pro_league", "goal": "NFL/CFL/UFL team contacts and tryout pages", "depth": "team", "priority": "high"},
    {"category": "indoor_arena_league", "goal": "Indoor/arena team directories and tryouts", "depth": "team", "priority": "medium"},
    {"category": "developmental_league", "goal": "Developmental pro tryout and operations contacts", "depth": "tryout", "priority": "medium"},
    {"category": "semi_pro_league", "goal": "Semi-pro league operators and team contacts", "depth": "league", "priority": "medium"},
    {"category": "adult_amateur_league", "goal": "Adult amateur league registration and contacts", "depth": "registration", "priority": "medium"},
    {"category": "college_association", "goal": "NCAA/NAIA/NJCAA/CCCAA school directories", "depth": "directory", "priority": "high"},
    {"category": "college_conference", "goal": "Conference football staff and recruiting pages", "depth": "staff", "priority": "high"},
    {"category": "high_school_state_association", "goal": "State association school/program directories", "depth": "directory", "priority": "high"},
    {"category": "flag_league", "goal": "NFL FLAG and adult flag league finders", "depth": "registration", "priority": "high"},
    {"category": "youth_league", "goal": "Pop Warner, AYF, USA Football public resources", "depth": "league", "priority": "medium"},
    {"category": "adult_rec_league", "goal": "Parks/rec and adult rec league contacts", "depth": "registration", "priority": "low"},
    {"category": "national_federation", "goal": "IFAF member federation pages", "depth": "federation", "priority": "high"},
    {"category": "international_league", "goal": "International league team directories", "depth": "team", "priority": "medium"},
]

ADDITIONAL_BACKLOG = [
    {"source_id": "nccaa", "source_name": "NCCAA Member Schools", "source_category": "college_association", "football_type": "tackle", "opportunity_level": "college_d3", "country": "US", "region": "North America", "base_url": "https://www.nccaa.org", "directory_url": "https://www.nccaa.org/schools", "robots_policy_url": "", "adapter_name": "generic_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "Christian college athletics", "expansion_priority": "low", "coverage_goal": "NCCAA football programs", "source_depth": "directory", "crawl_strategy": "static_html", "status": "needs_review"},
    {"source_id": "club_college", "source_name": "College Club Football Association", "source_category": "college_association", "football_type": "tackle", "opportunity_level": "club_college", "country": "US", "region": "North America", "base_url": "https://www.ncfafootball.org", "directory_url": "https://www.ncfafootball.org/", "robots_policy_url": "", "adapter_name": "generic_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "Club college football", "expansion_priority": "medium", "coverage_goal": "Club college team contacts", "source_depth": "directory", "crawl_strategy": "static_html", "status": "needs_review"},
    {"source_id": "xfl_alumni", "source_name": "XFL Alumni Network", "source_category": "pro_league", "football_type": "tackle", "opportunity_level": "UFL", "country": "US", "region": "North America", "base_url": "https://www.theufl.com", "directory_url": "https://www.theufl.com/teams", "robots_policy_url": "", "adapter_name": "league_team_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "UFL successor league teams", "expansion_priority": "high", "coverage_goal": "UFL team personnel contacts", "source_depth": "team", "crawl_strategy": "static_html", "status": "active"},
    {"source_id": "aaf_indoor", "source_name": "American Arena League", "source_category": "indoor_arena_league", "football_type": "tackle", "opportunity_level": "indoor_arena", "country": "US", "region": "North America", "base_url": "https://www.americanarenaleague.com", "directory_url": "https://www.americanarenaleague.com/teams", "robots_policy_url": "", "adapter_name": "league_team_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "Indoor arena teams", "expansion_priority": "medium", "coverage_goal": "Arena team tryout contacts", "source_depth": "team", "crawl_strategy": "static_html", "status": "needs_review"},
    {"source_id": "gfl", "source_name": "German Football League", "source_category": "international_league", "football_type": "tackle", "opportunity_level": "international_league", "country": "DE", "region": "Europe", "base_url": "https://www.gfl.info", "directory_url": "https://www.gfl.info/", "robots_policy_url": "", "adapter_name": "league_team_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "German pro league", "expansion_priority": "medium", "coverage_goal": "GFL club contacts", "source_depth": "team", "crawl_strategy": "static_html", "status": "needs_review"},
    {"source_id": "afa_ca", "source_name": "Football Canada", "source_category": "national_federation", "football_type": "both", "opportunity_level": "international_federation", "country": "CA", "region": "North America", "base_url": "https://www.footballcanada.com", "directory_url": "https://www.footballcanada.com/", "robots_policy_url": "", "adapter_name": "national_federation_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "Canada federation", "expansion_priority": "high", "coverage_goal": "Canadian federation contacts", "source_depth": "federation", "crawl_strategy": "static_html", "status": "active"},
    {"source_id": "ifaf_flag", "source_name": "IFAF Flag Football", "source_category": "national_federation", "football_type": "flag", "opportunity_level": "international_federation", "country": "INT", "region": "Global", "base_url": "https://www.americanfootball.sport", "directory_url": "https://www.americanfootball.sport/", "robots_policy_url": "", "adapter_name": "national_federation_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "International flag pathways", "expansion_priority": "medium", "coverage_goal": "IFAF flag federation contacts", "source_depth": "federation", "crawl_strategy": "static_html", "status": "needs_review"},
    {"source_id": "hs_tx", "source_name": "Texas UIL Football", "source_category": "high_school_state_association", "football_type": "tackle", "opportunity_level": "high_school", "country": "US", "region": "North America", "base_url": "https://www.uiltexas.org", "directory_url": "https://www.uiltexas.org/football", "robots_policy_url": "", "adapter_name": "high_school_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "Texas HS athletics", "expansion_priority": "high", "coverage_goal": "TX district athletics pages", "source_depth": "directory", "crawl_strategy": "static_html", "status": "needs_review"},
    {"source_id": "hs_ca", "source_name": "California CIF Football", "source_category": "high_school_state_association", "football_type": "tackle", "opportunity_level": "high_school", "country": "US", "region": "North America", "base_url": "https://www.cifstate.org", "directory_url": "https://www.cifstate.org/sports/football", "robots_policy_url": "", "adapter_name": "high_school_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "California HS athletics", "expansion_priority": "high", "coverage_goal": "CA section athletics pages", "source_depth": "directory", "crawl_strategy": "static_html", "status": "needs_review"},
    {"source_id": "hs_fl", "source_name": "Florida FHSAA Football", "source_category": "high_school_state_association", "football_type": "tackle", "opportunity_level": "high_school", "country": "US", "region": "North America", "base_url": "https://fhsaa.com", "directory_url": "https://fhsaa.com/sports/football", "robots_policy_url": "", "adapter_name": "high_school_directory_adapter", "requires_render_js": "false", "official_source": "true", "search_allowed": "true", "notes": "Florida HS athletics", "expansion_priority": "high", "coverage_goal": "FL district athletics pages", "source_depth": "directory", "crawl_strategy": "static_html", "status": "needs_review"},
]


def _enrich_source(source: dict[str, str]) -> dict[str, str]:
    row = dict(source)
    category = row.get("source_category", "")
    target = next((t for t in COVERAGE_TARGETS if t["category"] == category), None)
    row.setdefault("expansion_priority", target["priority"] if target else "medium")
    row.setdefault("coverage_goal", target["goal"] if target else f"Expand {category} coverage")
    row.setdefault("source_depth", target["depth"] if target else "directory")
    if row.get("requires_render_js") == "true":
        row.setdefault("crawl_strategy", "render_js")
    elif not row.get("directory_url"):
        row.setdefault("crawl_strategy", "manual_seed")
    else:
        row.setdefault("crawl_strategy", "static_html")
    row.setdefault("status", "active")
    return row


def expand_source_registry(*, scope: str = "all") -> dict[str, int]:
    ensure_dirs()
    build_source_registry()
    existing = read_csv(SOURCE_REGISTRY_PATH) or DEFAULT_SOURCES
    existing_ids = {s.get("source_id") for s in existing}

    expanded: list[dict[str, str]] = [_enrich_source(s) for s in existing]
    backlog: list[dict[str, str]] = []
    manual_review: list[dict[str, str]] = []

    for extra in ADDITIONAL_BACKLOG:
        if extra["source_id"] not in existing_ids:
            backlog.append(_enrich_source(extra))

    for target in COVERAGE_TARGETS:
        covered = [s for s in expanded if s.get("source_category") == target["category"]]
        if not covered:
            backlog.append({
                "source_id": f"gap_{target['category']}",
                "source_name": f"Gap: {target['category']}",
                "source_category": target["category"],
                "football_type": "both",
                "opportunity_level": "unknown",
                "country": "",
                "region": "",
                "base_url": "",
                "directory_url": "",
                "robots_policy_url": "",
                "adapter_name": "generic_directory_adapter",
                "requires_render_js": "false",
                "official_source": "false",
                "search_allowed": "true",
                "notes": f"Coverage gap — needs official source seed",
                "expansion_priority": target["priority"],
                "coverage_goal": target["goal"],
                "source_depth": target["depth"],
                "crawl_strategy": "manual_seed",
                "status": "needs_review",
            })

    for row in expanded + backlog:
        if row.get("status") == "needs_review" or not row.get("directory_url"):
            manual_review.append({
                "review_id": f"sr-{row.get('source_id', '')}",
                "attempted_url": row.get("directory_url", row.get("base_url", "")),
                "source_id": row.get("source_id", ""),
                "organization_name": row.get("source_name", ""),
                "reason": "needs_official_source" if not row.get("directory_url") else "needs_review",
                "category": row.get("source_category", ""),
                "created_at": "",
                "notes": row.get("coverage_goal", ""),
            })

    write_csv(SOURCE_REGISTRY_PATH, expanded, EXPANDED_SOURCE_REGISTRY_FIELDNAMES)
    write_csv(OUTPUT_SOURCE_REGISTRY_EXPANDED, expanded + backlog, EXPANDED_SOURCE_REGISTRY_FIELDNAMES)
    write_csv(OUTPUT_SOURCE_REGISTRY_BACKLOG, backlog, EXPANDED_SOURCE_REGISTRY_FIELDNAMES)
    write_csv(
        OUTPUT_SOURCE_REGISTRY_MANUAL_REVIEW,
        manual_review,
        ["review_id", "attempted_url", "source_id", "organization_name", "reason", "category", "created_at", "notes"],
    )

    return {
        "expanded": len(expanded),
        "backlog": len(backlog),
        "manual_review": len(manual_review),
    }
