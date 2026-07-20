"""CSV read/write utilities."""

from __future__ import annotations

import csv
from pathlib import Path
from typing import Iterable, Sequence


def read_csv(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        return [{k: (v or "").strip() for k, v in row.items()} for row in reader]


def write_csv(path: Path, rows: Sequence[dict[str, str]], fieldnames: Sequence[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow({k: row.get(k, "") for k in fieldnames})


def append_csv(path: Path, rows: Sequence[dict[str, str]], fieldnames: Sequence[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    exists = path.exists() and path.stat().st_size > 0
    with path.open("a", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        if not exists:
            writer.writeheader()
        for row in rows:
            writer.writerow({k: row.get(k, "") for k in fieldnames})


ORG_FIELDNAMES = [
    "organization_id", "organization_name", "organization_type", "football_type",
    "opportunity_level", "governing_body", "league_name", "conference", "division",
    "country", "region", "state_province", "city", "website_url", "football_url",
    "staff_url", "contact_url", "tryout_url", "registration_url", "recruiting_url",
    "camps_url", "source_url", "source_type", "source_official", "discovery_method",
    "confidence", "last_verified_at", "notes", "manual_review_status",
    "best_contact_path_type", "best_contact_url", "best_contact_id",
    "verification_status", "recheck_after", "coverage_status",
]

CONTACT_FIELDNAMES = [
    "contact_id", "organization_id", "organization_name", "organization_type",
    "football_type", "opportunity_level", "country", "state_province", "city",
    "contact_name", "title", "role_bucket", "email", "phone", "contact_form_url",
    "staff_profile_url", "official_social_url", "source_url", "source_domain",
    "source_official", "confidence", "contact_allowed", "outreach_allowed",
    "last_verified_at", "notes", "manual_review_reason",
    "verification_status", "contact_priority", "contact_path_type",
    "last_seen_at", "first_seen_at", "source_last_modified", "source_page_hash",
    "recheck_after", "verification_notes", "stale_reason", "replacement_contact_id",
    "athlete_use_allowed", "manual_verified_by", "manual_verified_at",
]

OPPORTUNITY_FIELDNAMES = [
    "opportunity_id", "organization_id", "opportunity_type", "title", "description",
    "football_type", "opportunity_level", "eligibility_notes", "age_group",
    "gender_category", "location", "start_date", "end_date", "application_url",
    "registration_url", "contact_id", "source_url", "source_official", "confidence",
    "last_verified_at", "notes",
    "opportunity_current_status", "application_deadline", "season_context",
    "next_action", "recheck_after",
]

MANUAL_REVIEW_FIELDNAMES = [
    "review_id", "attempted_url", "source_id", "organization_name", "reason",
    "category", "created_at", "notes",
]

RUN_LOG_FIELDNAMES = [
    "timestamp", "command", "source_id", "url", "status", "http_status",
    "message", "duration_ms",
]

SOURCE_REGISTRY_FIELDNAMES = [
    "source_id", "source_name", "source_category", "football_type",
    "opportunity_level", "country", "region", "base_url", "directory_url",
    "robots_policy_url", "adapter_name", "requires_render_js", "official_source",
    "search_allowed", "notes",
]

EXPANDED_SOURCE_REGISTRY_FIELDNAMES = SOURCE_REGISTRY_FIELDNAMES + [
    "expansion_priority", "coverage_goal", "source_depth", "crawl_strategy",
    "status",
]

DISCOVERY_LOG_FIELDNAMES = [
    "timestamp", "depth", "parent_org_id", "discovered_url", "organization_name",
    "organization_type", "status", "message",
]

ATHLETE_PATHWAY_SUMMARY_FIELDS = [
    "athlete_id", "best_25_count", "additional_75_count", "fallback_count",
    "nearby_count", "remote_count", "international_count", "flag_alternatives",
    "tackle_alternatives", "college_alternatives", "proof_gaps", "summary",
    "requested_levels", "exact_best_count", "additional_alternative_count",
    "shortfall_from_25", "best_level_distribution", "relaxed_level_distribution",
    "excluded_professional_count", "excluded_unknown_count",
]

SOURCE_SNAPSHOT_FIELDNAMES = [
    "source_url", "final_url", "http_status", "fetched_at", "content_type",
    "page_title", "text_excerpt", "page_hash", "emails_found", "phones_found",
    "names_found", "links_found", "robots_allowed", "render_js_used", "parser_used",
    "error_type", "error_message",
]

REVERIFICATION_LOG_FIELDNAMES = [
    "contact_id", "organization_name", "source_url", "previous_status",
    "new_status", "stale_reason", "checked_at", "notes",
]

GOOGLE_VERIFIED_CONTACT_FIELDS = [
    "organization_name", "opportunity_level", "football_type", "country",
    "state_province", "city", "best_contact_path_type", "contact_name", "title",
    "email", "phone", "contact_form_url", "staff_profile_url", "source_url",
    "verification_status", "contact_priority", "athlete_use_allowed",
    "last_seen_at", "recheck_after", "why_this_contact", "warnings", "notes",
]

ATHLETE_TARGET_BOARD_FIELDS = [
    "athlete_id", "organization_id", "organization_name", "opportunity_level",
    "best_contact_path_type", "best_contact_url", "best_email", "verification_status",
    "contact_priority", "recheck_after", "next_action", "warnings", "missing_proof",
]

ATHLETE_OPPORTUNITY_MAP_FIELDS = ATHLETE_TARGET_BOARD_FIELDS + [
    "target_tier", "target_rank", "pathway_type", "is_fallback", "why_this_target",
    "expansion_tier", "fit_reason", "why_recommended", "risk_warning",
    "intent_family", "requested_levels", "organization_level", "level_match_type",
    "geography_match_type", "football_type_match", "academic_fit_status",
    "eligibility_status", "final_score", "score_components",
    "hard_constraints_passed", "relaxation_applied", "exclusion_reason",
]

ATHLETE_CONTACT_PLAN_FIELDS = [
    "athlete_id", "day", "action", "organization_name", "contact_path",
    "verification_status", "notes",
]

ATHLETE_OUTREACH_DRAFT_FIELDS = [
    "athlete_id", "organization_name", "draft_subject", "draft_body",
    "follow_up_days", "warnings", "draft_only",
]

ATHLETE_MISSING_PROOF_FIELDS = [
    "athlete_id", "proof_item", "priority", "notes",
]

URGENT_ATHLETE_BOARD_FIELDS = ATHLETE_TARGET_BOARD_FIELDS + ["urgency_rank", "why_this_target"]

URGENT_PARENT_COACH_SUMMARY_FIELDS = [
    "athlete_id", "summary_line", "target_count", "verified_count",
    "fallback_count", "manual_review_count", "missing_proof_summary", "week_plan",
]

CURRENT_ATHLETE_TARGET_FIELDS = [
    "athlete_id", "athlete_name_optional", "position", "grad_year", "current_level",
    "desired_levels", "states_regions", "country_preference", "football_type",
    "radius_miles", "academic_gpa_optional", "film_link_optional",
    "profile_link_optional", "urgency", "notes",
]
