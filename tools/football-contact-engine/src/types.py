"""Normalized record types for the Football Contact Verification Engine."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field, fields
from datetime import datetime, timezone
from typing import Any, Optional


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


ORGANIZATION_TYPES = frozenset({
    "league", "team", "club", "franchise", "federation", "school", "college",
    "high_school", "youth_org", "tournament", "camp", "facility", "unknown",
})

FOOTBALL_TYPES = frozenset({"tackle", "flag", "both", "unknown"})

OPPORTUNITY_LEVELS = frozenset({
    "NFL", "CFL", "UFL", "pro", "developmental_pro", "indoor_arena", "semi_pro",
    "adult_amateur", "adult_recreational", "college_fbs", "college_fcs",
    "college_d2", "college_d3", "naia", "juco", "cccaa", "club_college",
    "high_school", "youth", "international_federation", "international_club",
    "international_league", "flag_youth", "flag_adult", "flag_elite", "unknown",
})

ROLE_BUCKETS = frozenset({
    "head_coach", "position_coach", "recruiting", "player_personnel",
    "general_manager", "owner", "athletic_director", "league_operator",
    "camp_director", "tryout_contact", "registration_contact", "general_contact",
    "media", "unknown",
})

OPPORTUNITY_TYPES = frozenset({
    "roster_spot", "tryout", "camp", "combine", "showcase",
    "recruiting_questionnaire", "registration", "transfer_interest",
    "adult_league_registration", "flag_league_registration", "tournament",
    "national_team_tryout", "unknown",
})


def _dataclass_to_row(obj: Any) -> dict[str, str]:
    row: dict[str, str] = {}
    for f in fields(obj):
        val = getattr(obj, f.name)
        if val is None:
            row[f.name] = ""
        elif isinstance(val, bool):
            row[f.name] = "true" if val else "false"
        else:
            row[f.name] = str(val)
    return row


@dataclass
class FootballOrganization:
    organization_id: str = ""
    organization_name: str = ""
    organization_type: str = "unknown"
    football_type: str = "unknown"
    opportunity_level: str = "unknown"
    governing_body: str = ""
    league_name: str = ""
    conference: str = ""
    division: str = ""
    country: str = ""
    region: str = ""
    state_province: str = ""
    city: str = ""
    website_url: str = ""
    football_url: str = ""
    staff_url: str = ""
    contact_url: str = ""
    tryout_url: str = ""
    registration_url: str = ""
    recruiting_url: str = ""
    camps_url: str = ""
    source_url: str = ""
    source_type: str = ""
    source_official: bool = False
    discovery_method: str = ""
    confidence: int = 0
    last_verified_at: str = ""
    notes: str = ""
    manual_review_status: str = ""
    best_contact_path_type: str = ""
    best_contact_url: str = ""
    best_contact_id: str = ""
    verification_status: str = ""
    recheck_after: str = ""
    coverage_status: str = ""

    def to_row(self) -> dict[str, str]:
        return _dataclass_to_row(self)


@dataclass
class FootballContact:
    contact_id: str = ""
    organization_id: str = ""
    organization_name: str = ""
    organization_type: str = "unknown"
    football_type: str = "unknown"
    opportunity_level: str = "unknown"
    country: str = ""
    state_province: str = ""
    city: str = ""
    contact_name: str = ""
    title: str = ""
    role_bucket: str = "unknown"
    email: str = ""
    phone: str = ""
    contact_form_url: str = ""
    staff_profile_url: str = ""
    official_social_url: str = ""
    source_url: str = ""
    source_domain: str = ""
    source_official: bool = False
    confidence: int = 0
    contact_allowed: bool = False
    outreach_allowed: bool = False
    last_verified_at: str = ""
    notes: str = ""
    manual_review_reason: str = ""
    verification_status: str = ""
    contact_priority: str = ""
    contact_path_type: str = ""
    last_seen_at: str = ""
    first_seen_at: str = ""
    source_last_modified: str = ""
    source_page_hash: str = ""
    recheck_after: str = ""
    verification_notes: str = ""
    stale_reason: str = ""
    replacement_contact_id: str = ""
    athlete_use_allowed: bool = False
    manual_verified_by: str = ""
    manual_verified_at: str = ""

    def to_row(self) -> dict[str, str]:
        return _dataclass_to_row(self)


@dataclass
class FootballOpportunity:
    opportunity_id: str = ""
    organization_id: str = ""
    opportunity_type: str = "unknown"
    title: str = ""
    description: str = ""
    football_type: str = "unknown"
    opportunity_level: str = "unknown"
    eligibility_notes: str = ""
    age_group: str = ""
    gender_category: str = ""
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    application_url: str = ""
    registration_url: str = ""
    contact_id: str = ""
    source_url: str = ""
    source_official: bool = False
    confidence: int = 0
    last_verified_at: str = ""
    notes: str = ""
    opportunity_current_status: str = ""
    application_deadline: str = ""
    season_context: str = ""
    next_action: str = ""
    recheck_after: str = ""

    def to_row(self) -> dict[str, str]:
        return _dataclass_to_row(self)


@dataclass
class ManualReviewRow:
    review_id: str = ""
    attempted_url: str = ""
    source_id: str = ""
    organization_name: str = ""
    reason: str = ""
    category: str = ""
    created_at: str = field(default_factory=utc_now_iso)
    notes: str = ""

    def to_row(self) -> dict[str, str]:
        return _dataclass_to_row(self)


@dataclass
class RunLogEntry:
    timestamp: str = field(default_factory=utc_now_iso)
    command: str = ""
    source_id: str = ""
    url: str = ""
    status: str = ""
    http_status: str = ""
    message: str = ""
    duration_ms: str = ""

    def to_row(self) -> dict[str, str]:
        return _dataclass_to_row(self)


@dataclass
class AdapterResult:
    organizations: list[FootballOrganization] = field(default_factory=list)
    contacts: list[FootballContact] = field(default_factory=list)
    opportunities: list[FootballOpportunity] = field(default_factory=list)
    manual_reviews: list[ManualReviewRow] = field(default_factory=list)
    logs: list[RunLogEntry] = field(default_factory=list)


def row_to_org(row: dict[str, str]) -> FootballOrganization:
    return FootballOrganization(**{k: _coerce_field(FootballOrganization, k, row.get(k, "")) for k in _field_names(FootballOrganization)})


def row_to_contact(row: dict[str, str]) -> FootballContact:
    return FootballContact(**{k: _coerce_field(FootballContact, k, row.get(k, "")) for k in _field_names(FootballContact)})


def row_to_opportunity(row: dict[str, str]) -> FootballOpportunity:
    return FootballOpportunity(**{k: _coerce_field(FootballOpportunity, k, row.get(k, "")) for k in _field_names(FootballOpportunity)})


def _field_names(cls: type) -> list[str]:
    return [f.name for f in fields(cls)]


def _coerce_field(cls: type, name: str, val: str) -> Any:
    field_map = {f.name: f for f in fields(cls)}
    f = field_map.get(name)
    if f is None:
        return val
    is_bool = f.type is bool or f.type == "bool"
    is_int = f.type is int or f.type == "int"
    if val == "":
        bool_fields = ("source_official", "contact_allowed", "outreach_allowed", "athlete_use_allowed")
        if is_bool:
            return False if name in bool_fields else f.default if f.default is not field else False
        if is_int:
            return 0 if f.default is field else f.default
        return f.default if f.default is not field else ""
    if is_bool:
        return val.lower() in ("true", "1", "yes")
    if is_int:
        try:
            return int(val)
        except ValueError:
            return 0
    return val
