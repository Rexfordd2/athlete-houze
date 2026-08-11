"""Canonical football-program record model."""

from __future__ import annotations

from dataclasses import asdict, dataclass, fields
from typing import Any

from ..types import utc_now_iso

# Varsity college tiers offered in Athlete Houze intake (frozen for this registry).
SUPPORTED_CANONICAL_LEVELS = (
    "college_fbs",
    "college_fcs",
    "college_d2",
    "college_d3",
    "naia",
    "juco",
    "cccaa",
)

PROGRAM_STATUS_VALUES = frozenset({
    "active",
    "provisional",
    "reclassifying",
    "announced_future",
    "suspended",
    "discontinued",
    "defunct",
    "unresolved",
})

CONTACT_READINESS_VALUES = frozenset({
    "verified_recruiting_contact",
    "verified_staff_directory",
    "verified_recruiting_questionnaire",
    "verified_football_page",
    "verified_athletics_page",
    "needs_contact_enrichment",
    "needs_manual_review",
    "do_not_use",
})

PROGRAM_FIELDNAMES = [
    "program_id",
    "governing_body_id",
    "canonical_institution_name",
    "public_display_name",
    "team_name",
    "nickname",
    "canonical_level",
    "pathway_family",
    "governing_body",
    "football_subdivision",
    "conference",
    "conference_effective_season",
    "country",
    "state_province",
    "city",
    "varsity_status",
    "membership_status",
    "program_status",
    "effective_start_season",
    "effective_end_season",
    "reclassification_status",
    "football_type",
    "institution_url",
    "athletics_url",
    "football_program_url",
    "football_staff_url",
    "recruiting_questionnaire_url",
    "camps_url",
    "official_directory_url",
    "primary_source_url",
    "primary_source_type",
    "secondary_source_urls",
    "source_authority",
    "source_last_checked_at",
    "program_last_verified_at",
    "contact_readiness",
    "manual_review_reason",
    "notes",
]


@dataclass
class FootballProgram:
    program_id: str = ""
    governing_body_id: str = ""
    canonical_institution_name: str = ""
    public_display_name: str = ""
    team_name: str = ""
    nickname: str = ""
    canonical_level: str = ""
    pathway_family: str = "college"
    governing_body: str = ""
    football_subdivision: str = ""
    conference: str = ""
    conference_effective_season: str = ""
    country: str = "US"
    state_province: str = ""
    city: str = ""
    varsity_status: str = "varsity"
    membership_status: str = "active"
    program_status: str = "active"
    effective_start_season: str = ""
    effective_end_season: str = ""
    reclassification_status: str = ""
    football_type: str = "tackle"
    institution_url: str = ""
    athletics_url: str = ""
    football_program_url: str = ""
    football_staff_url: str = ""
    recruiting_questionnaire_url: str = ""
    camps_url: str = ""
    official_directory_url: str = ""
    primary_source_url: str = ""
    primary_source_type: str = ""
    secondary_source_urls: str = ""
    source_authority: str = ""
    source_last_checked_at: str = ""
    program_last_verified_at: str = ""
    contact_readiness: str = "needs_contact_enrichment"
    manual_review_reason: str = ""
    notes: str = ""

    def to_row(self) -> dict[str, str]:
        row: dict[str, str] = {}
        for f in fields(self):
            val = getattr(self, f.name)
            row[f.name] = "" if val is None else str(val)
        return row

    @classmethod
    def from_row(cls, row: dict[str, str]) -> "FootballProgram":
        kwargs: dict[str, Any] = {}
        for f in fields(cls):
            kwargs[f.name] = (row.get(f.name) or "").strip()
        return cls(**kwargs)


def ensure_timestamps(program: FootballProgram, *, checked_at: str | None = None) -> FootballProgram:
    ts = checked_at or utc_now_iso()
    if not program.source_last_checked_at:
        program.source_last_checked_at = ts
    if not program.program_last_verified_at and program.program_status == "active":
        program.program_last_verified_at = ts
    return program


def derive_contact_readiness(program: FootballProgram) -> str:
    """Honest readiness from available official paths — never invents coach contacts."""
    if program.contact_readiness == "do_not_use":
        return "do_not_use"
    if program.recruiting_questionnaire_url:
        return "verified_recruiting_questionnaire"
    if program.football_staff_url:
        return "verified_staff_directory"
    if program.football_program_url:
        return "verified_football_page"
    if program.athletics_url:
        return "verified_athletics_page"
    if program.manual_review_reason:
        return "needs_manual_review"
    return "needs_contact_enrichment"


def program_to_dict(program: FootballProgram) -> dict[str, str]:
    return asdict(program)
