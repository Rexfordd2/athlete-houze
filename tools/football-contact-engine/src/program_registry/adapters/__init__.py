"""Program registry adapters package."""

from .directories import (
    extract_team_options_from_schedule_html,
    fetch_cccaa_football,
    fetch_naia_football,
    fetch_njcaa_football,
)
from .ncaa import fetch_all_ncaa_football, fetch_ncaa_division, parse_ncaa_member_list

__all__ = [
    "fetch_all_ncaa_football",
    "fetch_ncaa_division",
    "parse_ncaa_member_list",
    "fetch_naia_football",
    "fetch_njcaa_football",
    "fetch_cccaa_football",
    "extract_team_options_from_schedule_html",
]
