"""NAIA / NJCAA / CCCAA (3C2A) football schedule-directory adapters."""

from __future__ import annotations

import re
from pathlib import Path

from ..fetch import fetch_registry_url
from ..identity import make_program_id
from ..model import FootballProgram, derive_contact_readiness, ensure_timestamps

# Official PrestoSports statistics sites linked from governing-body football hubs.
NAIA_SCHEDULE_URL = "https://demo-naiastats.prestosports.com/sports/fball/2025-26/schedule"
NAIA_FOOTBALL_HUB = "https://www.naia.org/sports/football"

NJCAA_DI_SCHEDULE_URL = "https://njcaastats.prestosports.com/sports/fball/2025-26/div1/schedule"
NJCAA_DIII_SCHEDULE_URL = "https://njcaastats.prestosports.com/sports/fball/2025-26/div3/schedule"
NJCAA_FOOTBALL_HUB = "https://www.njcaa.org/sports/fball/index"

CCCAA_SCHEDULE_URL = "https://3c2asports.org/sports/fball/2025-26/schedule"
CCCAA_FOOTBALL_HUB = "https://3c2asports.org/sports/fball"


class DirectorySourceError(RuntimeError):
    pass


_SKIP_OPTIONS = frozenset({
    "", "all", "team", "select", "season", "conference", "type", "division",
})


def extract_team_options_from_schedule_html(html: str) -> list[str]:
    """Parse team filter <select> options from official schedule pages."""
    if not html or "<select" not in html.lower():
        raise DirectorySourceError("schedule HTML missing or too short")
    match = re.search(
        r"<select[^>]*(?:name|id)=[\"'][^\"']*team[^\"']*[\"'][^>]*>(.*?)</select>",
        html,
        re.I | re.S,
    )
    if not match:
        raise DirectorySourceError("team selector not found in schedule HTML")
    options = re.findall(r"<option[^>]*>([^<]+)</option>", match.group(1), re.I)
    names: list[str] = []
    seen: set[str] = set()
    for raw in options:
        name = re.sub(r"\s+", " ", raw).strip()
        key = name.lower()
        if key in _SKIP_OPTIONS or key in seen:
            continue
        # Filter season-looking options
        if re.fullmatch(r"\d{4}-\d{2}", name):
            continue
        seen.add(key)
        names.append(name)
    if not names:
        raise DirectorySourceError("team selector produced zero teams")
    return names


def _programs_from_names(
    names: list[str],
    *,
    canonical_level: str,
    governing_body: str,
    primary_source_url: str,
    official_directory_url: str,
    retrieved_at: str,
    source_season: str,
    primary_source_type: str,
    football_subdivision: str = "",
    state_hint: str = "",
) -> list[FootballProgram]:
    programs: list[FootballProgram] = []
    for name in names:
        display = name.strip()
        # Stats sites often append (ST) location hints.
        state = state_hint
        m = re.search(r"\(([A-Za-z]{2})\)$", display)
        if m and not state:
            state = m.group(1).upper()
        program = FootballProgram(
            program_id=make_program_id(
                governing_body=governing_body,
                canonical_name=display,
                canonical_level=canonical_level,
                state_province=state,
            ),
            canonical_institution_name=display,
            public_display_name=display,
            team_name=f"{display} Football",
            canonical_level=canonical_level,
            pathway_family="college",
            governing_body=governing_body,
            football_subdivision=football_subdivision,
            conference="",
            conference_effective_season=source_season,
            country="US",
            state_province=state if governing_body != "cccaa" else (state or "CA"),
            varsity_status="varsity",
            membership_status="active",
            program_status="active",
            effective_start_season=source_season,
            football_type="tackle",
            official_directory_url=official_directory_url,
            primary_source_url=primary_source_url,
            primary_source_type=primary_source_type,
            source_authority="1_official_governing_body_directory",
            source_last_checked_at=retrieved_at,
            program_last_verified_at=retrieved_at,
            contact_readiness="needs_contact_enrichment",
            manual_review_reason="missing_institution_or_athletics_url",
            notes="sponsorship_proven_by_official_schedule_directory; athletics_url_pending",
        )
        if governing_body == "cccaa" and not program.state_province:
            program.state_province = "CA"
        program.contact_readiness = derive_contact_readiness(program)
        # Still mark manual review for missing institutional URL per Phase 7.
        if not program.institution_url and not program.athletics_url:
            program.contact_readiness = "needs_contact_enrichment"
            if not program.manual_review_reason:
                program.manual_review_reason = "missing_institution_or_athletics_url"
        programs.append(ensure_timestamps(program, checked_at=retrieved_at))
    return programs


def _fetch_schedule_teams(
    url: str,
    *,
    snapshot_path: Path | None,
    delay: float,
) -> tuple[list[str], str, str]:
    result = fetch_registry_url(url, delay=delay, timeout=90)
    if result.blocked or result.error or not result.text:
        raise DirectorySourceError(
            f"fetch failed for {url}: blocked={result.blocked} error={result.error}"
        )
    if snapshot_path is not None:
        snapshot_path.parent.mkdir(parents=True, exist_ok=True)
        snapshot_path.write_text(result.text, encoding="utf-8")
    names = extract_team_options_from_schedule_html(result.text)
    season_m = re.search(r"/(\d{4}-\d{2})/", url)
    season = season_m.group(1) if season_m else ""
    return names, result.retrieved_at, season


def fetch_naia_football(
    *,
    snapshot_dir: Path | None = None,
    delay: float = 0.5,
) -> tuple[list[FootballProgram], dict]:
    snap = (snapshot_dir / "naia_football_schedule.html") if snapshot_dir else None
    names, retrieved_at, season = _fetch_schedule_teams(NAIA_SCHEDULE_URL, snapshot_path=snap, delay=delay)
    programs = _programs_from_names(
        names,
        canonical_level="naia",
        governing_body="naia",
        primary_source_url=NAIA_SCHEDULE_URL,
        official_directory_url=NAIA_FOOTBALL_HUB,
        retrieved_at=retrieved_at,
        source_season=season,
        primary_source_type="naia_official_stats_schedule",
    )
    meta = {
        "adapter": "naia_football",
        "canonical_level": "naia",
        "source_url": NAIA_SCHEDULE_URL,
        "directory_url": NAIA_FOOTBALL_HUB,
        "retrieved_at": retrieved_at,
        "source_season": season,
        "official_active_count": len(programs),
        "official_total_count": len(programs),
        "provisional_count": 0,
        "reclassifying_count": 0,
    }
    return programs, meta


def fetch_njcaa_football(
    *,
    snapshot_dir: Path | None = None,
    delay: float = 0.5,
) -> tuple[list[FootballProgram], dict]:
    all_names: list[str] = []
    retrieved_at = ""
    season = ""
    for label, url in (("di", NJCAA_DI_SCHEDULE_URL), ("diii", NJCAA_DIII_SCHEDULE_URL)):
        snap = (snapshot_dir / f"njcaa_{label}_football_schedule.html") if snapshot_dir else None
        names, ts, seas = _fetch_schedule_teams(url, snapshot_path=snap, delay=delay)
        retrieved_at = ts
        season = seas or season
        all_names.extend(names)
    # Dedup by casefold across DI/DIII (should not overlap).
    deduped: list[str] = []
    seen: set[str] = set()
    for n in all_names:
        key = n.casefold()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(n)
    if not deduped:
        raise DirectorySourceError("NJCAA produced zero football teams")
    programs = _programs_from_names(
        deduped,
        canonical_level="juco",
        governing_body="njcaa",
        primary_source_url=NJCAA_DI_SCHEDULE_URL,
        official_directory_url=NJCAA_FOOTBALL_HUB,
        retrieved_at=retrieved_at,
        source_season=season,
        primary_source_type="njcaa_official_stats_schedule",
        football_subdivision="NJCAA",
    )
    meta = {
        "adapter": "njcaa_football",
        "canonical_level": "juco",
        "source_url": NJCAA_DI_SCHEDULE_URL,
        "secondary_source_url": NJCAA_DIII_SCHEDULE_URL,
        "directory_url": NJCAA_FOOTBALL_HUB,
        "retrieved_at": retrieved_at,
        "source_season": season,
        "official_active_count": len(programs),
        "official_total_count": len(programs),
        "di_count": 0,
        "diii_count": 0,
        "provisional_count": 0,
        "reclassifying_count": 0,
    }
    return programs, meta


def fetch_cccaa_football(
    *,
    snapshot_dir: Path | None = None,
    delay: float = 0.5,
) -> tuple[list[FootballProgram], dict]:
    """CCCAA intake tier — official association now brands as 3C2A."""
    snap = (snapshot_dir / "cccaa_3c2a_football_schedule.html") if snapshot_dir else None
    names, retrieved_at, season = _fetch_schedule_teams(
        CCCAA_SCHEDULE_URL, snapshot_path=snap, delay=delay
    )
    programs = _programs_from_names(
        names,
        canonical_level="cccaa",
        governing_body="cccaa",
        primary_source_url=CCCAA_SCHEDULE_URL,
        official_directory_url=CCCAA_FOOTBALL_HUB,
        retrieved_at=retrieved_at,
        source_season=season,
        primary_source_type="cccaa_3c2a_official_stats_schedule",
        football_subdivision="3C2A",
        state_hint="CA",
    )
    meta = {
        "adapter": "cccaa_football",
        "canonical_level": "cccaa",
        "source_url": CCCAA_SCHEDULE_URL,
        "directory_url": CCCAA_FOOTBALL_HUB,
        "retrieved_at": retrieved_at,
        "source_season": season,
        "official_active_count": len(programs),
        "official_total_count": len(programs),
        "provisional_count": 0,
        "reclassifying_count": 0,
        "notes": "CCCAA association public brand is 3C2A; intake canonical level remains cccaa",
    }
    return programs, meta
