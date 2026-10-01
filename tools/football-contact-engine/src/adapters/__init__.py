"""Adapter registry and dispatch."""

from __future__ import annotations

from .base import BaseAdapter
from .cccaa_directory_adapter import CccaaDirectoryAdapter
from .contact_page_adapter import ContactPageAdapter
from .generic_directory_adapter import GenericDirectoryAdapter
from .generic_staff_page_adapter import GenericStaffPageAdapter
from .high_school_directory_adapter import HighSchoolDirectoryAdapter
from .international_club_directory_adapter import InternationalClubDirectoryAdapter
from .league_team_directory_adapter import LeagueTeamDirectoryAdapter
from .manual_seed_adapter import ManualSeedAdapter
from .naia_directory_adapter import NaiaDirectoryAdapter
from .national_federation_adapter import NationalFederationAdapter
from .ncaa_directory_adapter import NcaaDirectoryAdapter
from .nfhs_state_association_adapter import NfhsStateAssociationAdapter
from .nfl_flag_finder_adapter import NflFlagFinderAdapter
from .njcaa_directory_adapter import NjcaaDirectoryAdapter

ADAPTER_REGISTRY: dict[str, BaseAdapter] = {
    "generic_directory_adapter": GenericDirectoryAdapter(),
    "generic_staff_page_adapter": GenericStaffPageAdapter(),
    "ncaa_directory_adapter": NcaaDirectoryAdapter(),
    "naia_directory_adapter": NaiaDirectoryAdapter(),
    "njcaa_directory_adapter": NjcaaDirectoryAdapter(),
    "cccaa_directory_adapter": CccaaDirectoryAdapter(),
    "nfhs_state_association_adapter": NfhsStateAssociationAdapter(),
    "high_school_directory_adapter": HighSchoolDirectoryAdapter(),
    "nfl_flag_finder_adapter": NflFlagFinderAdapter(),
    "national_federation_adapter": NationalFederationAdapter(),
    "international_club_directory_adapter": InternationalClubDirectoryAdapter(),
    "league_team_directory_adapter": LeagueTeamDirectoryAdapter(),
    "contact_page_adapter": ContactPageAdapter(),
    "manual_seed_adapter": ManualSeedAdapter(),
}


def get_adapter(name: str) -> BaseAdapter:
    adapter = ADAPTER_REGISTRY.get(name)
    if not adapter:
        return GenericDirectoryAdapter()
    return adapter
