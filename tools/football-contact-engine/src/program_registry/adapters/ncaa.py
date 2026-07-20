"""NCAA football directory adapters (FBS / FCS / D2 / D3)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Iterable

from ..fetch import absolute_https_url, fetch_registry_url
from ..identity import make_program_id
from ..model import FootballProgram, derive_contact_readiness, ensure_timestamps

NCAA_MEMBER_LIST_API = (
    "https://web3.ncaa.org/directory/api/directory/memberList"
    "?type=12&division={division}&sportCode=MFB"
)

NCAA_DIRECTORY_PAGE = (
    "https://web3.ncaa.org/directory/memberList"
    "?division={division}&sportCode=MFB&type=12"
)

DIVISION_CONFIG = {
    "I-FBS": {
        "canonical_level": "college_fbs",
        "football_subdivision": "FBS",
        "division_label": "I-FBS",
    },
    "I-FCS": {
        "canonical_level": "college_fcs",
        "football_subdivision": "FCS",
        "division_label": "I-FCS",
    },
    "II": {
        "canonical_level": "college_d2",
        "football_subdivision": "Division II",
        "division_label": "II",
    },
    "III": {
        "canonical_level": "college_d3",
        "football_subdivision": "Division III",
        "division_label": "III",
    },
}


class NcaaSourceError(RuntimeError):
    pass


def _classify_status(row: dict) -> tuple[str, str, str]:
    """Return program_status, membership_status, reclassification_status."""
    if str(row.get("deactive", "N")).upper() == "Y":
        return "discontinued", "inactive", ""
    provisional = bool(row.get("provisionalMember"))
    reclass_year = row.get("reclassYear")
    reclass_div = row.get("reclassDivision")
    if provisional:
        return "provisional", "provisional", "provisional_member"
    # Historical reclassYear values (e.g. 2013) are not current transitions.
    # Treat as reclassifying only when reclassDivision is set and academic markers
    # suggest an in-progress move (non-null reclassSubdivision / recent year).
    if reclass_div is not None and reclass_year is not None:
        try:
            year = int(reclass_year)
        except (TypeError, ValueError):
            year = 0
        academic_year = int(row.get("academicYear") or 0)
        # NCAA academicYear is end year of season window (e.g. 2027).
        if year and academic_year and year >= academic_year - 3:
            return "reclassifying", "reclassifying", f"to_division_{reclass_div}_year_{year}"
    return "active", "active", ""


def parse_ncaa_member_list(
    payload: list[dict] | str,
    *,
    division: str,
    retrieved_at: str,
    source_season: str = "",
) -> list[FootballProgram]:
    if isinstance(payload, str):
        data = json.loads(payload)
    else:
        data = payload
    if not isinstance(data, list) or not data:
        raise NcaaSourceError(f"NCAA {division} member list empty or malformed")

    cfg = DIVISION_CONFIG[division]
    directory_url = NCAA_DIRECTORY_PAGE.format(division=division)
    api_url = NCAA_MEMBER_LIST_API.format(division=division)
    programs: list[FootballProgram] = []

    for row in data:
        name = (row.get("nameOfficial") or "").strip()
        if not name:
            continue
        org_id = row.get("orgId")
        addr = row.get("memberOrgAddress") or {}
        state = (addr.get("state") or "").strip().upper()
        city = (addr.get("city") or "").strip()
        institution_url = absolute_https_url(row.get("webSiteUrl") or "")
        athletics_url = absolute_https_url(row.get("athleticWebUrl") or "")
        status, membership, reclass = _classify_status(row)
        program = FootballProgram(
            program_id=make_program_id(
                governing_body="ncaa",
                governing_body_id=str(org_id) if org_id is not None else "",
                domain=institution_url or athletics_url,
                canonical_name=name,
                canonical_level=cfg["canonical_level"],
                state_province=state,
            ),
            governing_body_id=str(org_id) if org_id is not None else "",
            canonical_institution_name=name,
            public_display_name=name,
            team_name=f"{name} Football",
            nickname=(row.get("nickname") or "").strip(),
            canonical_level=cfg["canonical_level"],
            pathway_family="college",
            governing_body="ncaa",
            football_subdivision=cfg["football_subdivision"],
            conference=(row.get("conferenceName") or "").strip(),
            conference_effective_season=source_season,
            country="US",
            state_province=state,
            city=city,
            varsity_status="varsity",
            membership_status=membership,
            program_status=status,
            effective_start_season=source_season,
            reclassification_status=reclass,
            football_type="tackle",
            institution_url=institution_url,
            athletics_url=athletics_url,
            official_directory_url=directory_url,
            primary_source_url=api_url,
            primary_source_type="ncaa_directory_api",
            source_authority="1_official_governing_body_directory",
            source_last_checked_at=retrieved_at,
            program_last_verified_at=retrieved_at if status == "active" else "",
            notes=f"ncaa_academic_year={row.get('academicYear') or ''}",
        )
        program.contact_readiness = derive_contact_readiness(program)
        if not program.institution_url and not program.athletics_url:
            program.manual_review_reason = "missing_institution_or_athletics_url"
            program.contact_readiness = "needs_manual_review"
        programs.append(ensure_timestamps(program, checked_at=retrieved_at))

    if not programs:
        raise NcaaSourceError(f"NCAA {division} produced zero football programs")
    return programs


def fetch_ncaa_division(
    division: str,
    *,
    snapshot_dir: Path | None = None,
    delay: float = 0.5,
) -> tuple[list[FootballProgram], dict]:
    if division not in DIVISION_CONFIG:
        raise NcaaSourceError(f"Unknown NCAA division key: {division}")
    api_url = NCAA_MEMBER_LIST_API.format(division=division)
    result = fetch_registry_url(api_url, delay=delay, timeout=60)
    if result.blocked or result.error or not result.text:
        raise NcaaSourceError(
            f"NCAA {division} fetch failed: blocked={result.blocked} error={result.error}"
        )
    try:
        payload = json.loads(result.text)
    except json.JSONDecodeError as exc:
        raise NcaaSourceError(f"NCAA {division} JSON parse failed: {exc}") from exc
    if not payload:
        raise NcaaSourceError(f"NCAA {division} returned empty list")

    academic_years = sorted({str(r.get("academicYear") or "") for r in payload if r.get("academicYear")})
    source_season = academic_years[-1] if academic_years else ""
    if snapshot_dir is not None:
        snapshot_dir.mkdir(parents=True, exist_ok=True)
        snap_path = snapshot_dir / f"ncaa_{division.replace('-', '_').lower()}_mfb.json"
        snap_path.write_text(result.text, encoding="utf-8")

    programs = parse_ncaa_member_list(
        payload,
        division=division,
        retrieved_at=result.retrieved_at,
        source_season=source_season,
    )
    meta = {
        "adapter": f"ncaa_{DIVISION_CONFIG[division]['canonical_level']}",
        "division": division,
        "canonical_level": DIVISION_CONFIG[division]["canonical_level"],
        "source_url": api_url,
        "directory_url": NCAA_DIRECTORY_PAGE.format(division=division),
        "retrieved_at": result.retrieved_at,
        "source_season": source_season,
        "official_active_count": sum(1 for p in programs if p.program_status == "active"),
        "official_total_count": len(programs),
        "provisional_count": sum(1 for p in programs if p.program_status == "provisional"),
        "reclassifying_count": sum(1 for p in programs if p.program_status == "reclassifying"),
    }
    return programs, meta


def fetch_all_ncaa_football(
    *,
    snapshot_dir: Path | None = None,
    delay: float = 0.5,
) -> tuple[list[FootballProgram], list[dict]]:
    all_programs: list[FootballProgram] = []
    metas: list[dict] = []
    for division in ("I-FBS", "I-FCS", "II", "III"):
        programs, meta = fetch_ncaa_division(division, snapshot_dir=snapshot_dir, delay=delay)
        all_programs.extend(programs)
        metas.append(meta)
    return all_programs, metas
