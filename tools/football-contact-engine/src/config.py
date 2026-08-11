"""Configuration and paths for the Football Opportunity Contact Engine."""

from __future__ import annotations

import os
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parent.parent
SRC_ROOT = TOOL_ROOT / "src"
DATA_DIR = TOOL_ROOT / "data"
OUTPUTS_DIR = TOOL_ROOT / "outputs"
DOCS_DIR = TOOL_ROOT / "docs"

SOURCE_REGISTRY_PATH = DATA_DIR / "source_registry.csv"

OUTPUT_ORGS = OUTPUTS_DIR / "discovered_organizations.csv"
OUTPUT_CONTACTS = OUTPUTS_DIR / "football_contacts.csv"
OUTPUT_OPPORTUNITIES = OUTPUTS_DIR / "football_opportunities.csv"
OUTPUT_MANUAL_REVIEW = OUTPUTS_DIR / "manual_review.csv"
OUTPUT_RUN_LOG = OUTPUTS_DIR / "run_log.csv"
OUTPUT_COVERAGE = OUTPUTS_DIR / "source_coverage_summary.csv"
OUTPUT_NIL_SCHOOLS = OUTPUTS_DIR / "nil_roster_school_directory.csv"
OUTPUT_NIL_CONTACTS = OUTPUTS_DIR / "nil_roster_football_contacts.csv"
OUTPUT_GOOGLE_CONTACTS = OUTPUTS_DIR / "google_sheets_contacts.csv"
OUTPUT_GOOGLE_OPPORTUNITIES = OUTPUTS_DIR / "google_sheets_opportunities.csv"
OUTPUT_GOOGLE_VERIFIED_CONTACTS = OUTPUTS_DIR / "google_sheets_verified_contacts.csv"
OUTPUT_GOOGLE_ATHLETE_TARGET_BOARD = OUTPUTS_DIR / "google_sheets_athlete_target_board.csv"
OUTPUT_GOOGLE_URGENT_ATHLETE_BOARD = OUTPUTS_DIR / "google_sheets_urgent_athlete_board.csv"
OUTPUT_GOOGLE_MANUAL_REVIEW = OUTPUTS_DIR / "google_sheets_manual_review.csv"
OUTPUT_SOURCE_SNAPSHOTS = OUTPUTS_DIR / "source_snapshots.csv"
OUTPUT_VERIFIED_CONTACTS = OUTPUTS_DIR / "verified_contacts.csv"
OUTPUT_STALE_CONTACTS = OUTPUTS_DIR / "stale_contacts.csv"
OUTPUT_CONTACT_REVERIFICATION_LOG = OUTPUTS_DIR / "contact_reverification_log.csv"
OUTPUT_ATHLETE_TARGET_BOARD = OUTPUTS_DIR / "athlete_target_board.csv"
OUTPUT_ATHLETE_CONTACT_PLAN = OUTPUTS_DIR / "athlete_contact_plan.csv"
OUTPUT_ATHLETE_OUTREACH_DRAFTS = OUTPUTS_DIR / "athlete_outreach_drafts.csv"
OUTPUT_ATHLETE_MISSING_PROOF = OUTPUTS_DIR / "athlete_missing_proof.csv"
OUTPUT_URGENT_ATHLETE_BOARD = OUTPUTS_DIR / "urgent_athlete_board.csv"
OUTPUT_URGENT_VERIFIED_CONTACTS = OUTPUTS_DIR / "urgent_verified_contacts.csv"
OUTPUT_URGENT_OUTREACH_DRAFTS = OUTPUTS_DIR / "urgent_outreach_drafts.csv"
OUTPUT_URGENT_PARENT_COACH_SUMMARY = OUTPUTS_DIR / "urgent_parent_coach_summary.csv"
OUTPUT_URGENT_MANUAL_REVIEW = OUTPUTS_DIR / "urgent_manual_review.csv"
OUTPUT_IMPORT_REPORT = OUTPUTS_DIR / "import_report.md"
OUTPUT_ZIP = OUTPUTS_DIR / "football_opportunity_engine.zip"

# RC-6 Complete Contact Lake outputs
OUTPUT_CONTACT_LAKE_ALL_CONTACTS = OUTPUTS_DIR / "contact_lake_all_contacts.csv"
OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS = OUTPUTS_DIR / "contact_lake_all_organizations.csv"
OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES = OUTPUTS_DIR / "contact_lake_all_opportunities.csv"
OUTPUT_CONTACT_LAKE_MANUAL_REVIEW = OUTPUTS_DIR / "contact_lake_manual_review.csv"
OUTPUT_CONTACT_LAKE_STALE_CONTACTS = OUTPUTS_DIR / "contact_lake_stale_contacts.csv"
OUTPUT_CONTACT_LAKE_SOURCE_SNAPSHOTS = OUTPUTS_DIR / "contact_lake_source_snapshots.csv"
OUTPUT_CONTACT_LAKE_COVERAGE_REPORT = OUTPUTS_DIR / "contact_lake_coverage_report.md"

# RC-6 Athlete-safe outputs
OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS = OUTPUTS_DIR / "athlete_ready_verified_contacts.csv"
OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS = OUTPUTS_DIR / "athlete_ready_best_contact_paths.csv"

# RC-6 Source registry expansion
OUTPUT_SOURCE_REGISTRY_EXPANDED = OUTPUTS_DIR / "source_registry_expanded.csv"
OUTPUT_SOURCE_REGISTRY_BACKLOG = OUTPUTS_DIR / "source_registry_backlog.csv"
OUTPUT_SOURCE_REGISTRY_MANUAL_REVIEW = OUTPUTS_DIR / "source_registry_manual_review.csv"

# RC-6 Discovery
OUTPUT_DISCOVERY_RUN_LOG = OUTPUTS_DIR / "discovery_run_log.csv"
OUTPUT_DISCOVERY_MANUAL_REVIEW = OUTPUTS_DIR / "discovery_manual_review.csv"

# RC-6 Athlete opportunity map
OUTPUT_ATHLETE_OPPORTUNITY_MAP = OUTPUTS_DIR / "athlete_opportunity_map.csv"
OUTPUT_ATHLETE_BEST_25_TARGETS = OUTPUTS_DIR / "athlete_best_25_targets.csv"
OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS = OUTPUTS_DIR / "athlete_additional_75_targets.csv"
OUTPUT_ATHLETE_PATHWAY_SUMMARY = OUTPUTS_DIR / "athlete_pathway_summary.csv"
OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS = OUTPUTS_DIR / "athlete_manual_review_targets.csv"

# RC-6 Workbook
OUTPUT_WORKBOOK = OUTPUTS_DIR / "football_opportunity_graph_workbook.xlsx"

# RC-7 Manual review conversion + contact coverage expansion
OUTPUT_MANUAL_REVIEW_CONVERSION_ANALYSIS = OUTPUTS_DIR / "manual_review_conversion_analysis.csv"
OUTPUT_MANUAL_REVIEW_FAILURE_PATTERNS = OUTPUTS_DIR / "manual_review_failure_patterns.md"
OUTPUT_CONTACT_RESOLUTION_LOG = OUTPUTS_DIR / "contact_resolution_log.csv"
OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS = OUTPUTS_DIR / "resolved_manual_review_contacts.csv"
OUTPUT_RESOLVED_MANUAL_REVIEW_ORGANIZATIONS = OUTPUTS_DIR / "resolved_manual_review_organizations.csv"
OUTPUT_UNRESOLVED_ORGANIZATIONS = OUTPUTS_DIR / "unresolved_organizations.csv"
OUTPUT_UNRESOLVED_FAILURE_REPORT = OUTPUTS_DIR / "unresolved_failure_report.md"
OUTPUT_SITEMAP_CONTACT_CANDIDATES = OUTPUTS_DIR / "sitemap_contact_candidates.csv"
OUTPUT_CONTACT_COVERAGE_DASHBOARD = OUTPUTS_DIR / "contact_coverage_dashboard.md"

# RC-7B Final manual review + contact lake quality lock
OUTPUT_FINAL_MANUAL_REVIEW_ANALYSIS = OUTPUTS_DIR / "final_manual_review_analysis.csv"
OUTPUT_FINAL_MANUAL_REVIEW_SUMMARY = OUTPUTS_DIR / "final_manual_review_summary.md"
OUTPUT_CONTACT_LAKE_QUALITY_AUDIT = OUTPUTS_DIR / "contact_lake_quality_audit.csv"
OUTPUT_CONTACT_LAKE_DEDUPED = OUTPUTS_DIR / "contact_lake_deduped.csv"
OUTPUT_CONTACT_LAKE_DUPLICATES_REMOVED = OUTPUTS_DIR / "contact_lake_duplicates_removed.csv"
OUTPUT_CONTACT_LAKE_QUALITY_REPORT = OUTPUTS_DIR / "contact_lake_quality_report.md"
OUTPUT_WEEKLY_PACKAGE_DIR = OUTPUTS_DIR / "current_athlete_weekly_package"

# RC-7C Starter pack isolation + output counts
OUTPUT_STARTER_PACK_CONTACTS = OUTPUTS_DIR / "starter_pack_contacts.csv"
OUTPUT_STARTER_PACK_ORGANIZATIONS = OUTPUTS_DIR / "starter_pack_organizations.csv"
OUTPUT_STARTER_PACK_OPPORTUNITIES = OUTPUTS_DIR / "starter_pack_opportunities.csv"
OUTPUT_COUNTS_JSON = OUTPUTS_DIR / "output_counts.json"
OUTPUT_COUNTS_MD = OUTPUTS_DIR / "output_counts.md"
OUTPUT_RESTORE_AUDIT = OUTPUTS_DIR / "contact_lake_restore_audit.md"
OUTPUT_MANUAL_REVIEW_BLOCKERS = OUTPUTS_DIR / "manual_review_blockers.md"
OUTPUT_BACKUPS_DIR = OUTPUTS_DIR / "backups"

# RC-7D Rebuild from discovery metadata
OUTPUT_RC7D_STARTING_STATE = OUTPUTS_DIR / "rc7d_rebuild_starting_state.md"
OUTPUT_REBUILD_SEEDS = OUTPUTS_DIR / "rebuild_contact_resolution_seeds.csv"
OUTPUT_REBUILD_WORKING = OUTPUTS_DIR / "contact_lake_rebuild_working.csv"
OUTPUT_REBUILD_LOG = OUTPUTS_DIR / "contact_lake_rebuild_log.csv"
OUTPUT_REBUILD_CHECKPOINTS_DIR = OUTPUTS_DIR / "checkpoints"
OUTPUT_CONTACT_LAKE_MERGE_REPORT = OUTPUTS_DIR / "contact_lake_merge_report.md"

# RC-8 Organization hydration + athlete target expansion
OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED = OUTPUTS_DIR / "contact_lake_organizations_hydrated.csv"
OUTPUT_ORGANIZATION_HYDRATION_REPORT = OUTPUTS_DIR / "organization_hydration_report.md"
OUTPUT_TARGET_EXPANSION_REPORT = OUTPUTS_DIR / "target_expansion_report.md"
OUTPUT_RC8_STARTING_STATE = OUTPUTS_DIR / "rc8_starting_state.md"

# Program registry — complete varsity coverage independent of contact lake
PROGRAM_REGISTRY_DIR = DATA_DIR / "program_registry"
PROGRAM_REGISTRY_SNAPSHOT_DIR = PROGRAM_REGISTRY_DIR / "snapshots"
OUTPUT_PROGRAM_REGISTRY_DIR = OUTPUTS_DIR / "program_registry"
OUTPUT_ACTIVE_FOOTBALL_PROGRAMS = OUTPUT_PROGRAM_REGISTRY_DIR / "active_football_programs.csv"
OUTPUT_ENGINE_PROGRAM_UNIVERSE = OUTPUT_PROGRAM_REGISTRY_DIR / "engine_program_universe.csv"

USER_AGENT = "AthleteHouze-FootballOpportunityEngine/0.1 (+https://athletehouze.com; public-directory-research)"

REJECTED_SEARCH_DOMAINS = frozenset({
    "spokeo.com", "whitepages.com", "beenverified.com", "truthfinder.com",
    "intelius.com", "peoplefinder.com", "radaris.com", "fastpeoplesearch.com",
    "linkedin.com", "facebook.com", "instagram.com", "tiktok.com",
    "reddit.com", "quora.com", "pinterest.com",
})

PREFERRED_SEARCH_DOMAINS = frozenset({
    ".edu", ".gov", ".org", "ncaa.org", "naia.org", "njcaa.org", "cccaa.org",
    "nfhs.org", "usafootball.com", "nflflag.com", "ifaf.org",
})


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    PROGRAM_REGISTRY_DIR.mkdir(parents=True, exist_ok=True)
    PROGRAM_REGISTRY_SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_PROGRAM_REGISTRY_DIR.mkdir(parents=True, exist_ok=True)


def get_env(key: str, default: str = "") -> str:
    return os.environ.get(key, default).strip()
