"""Isolate test writes from production outputs/ CSVs."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

TOOL_ROOT = Path(__file__).resolve().parent.parent
OUTPUTS_DIR = TOOL_ROOT / "outputs"

# Production CSVs that integration tests must not permanently overwrite.
_PROTECTED_OUTPUTS = (
    "contact_lake_all_contacts.csv",
    "contact_lake_all_organizations.csv",
    "contact_lake_all_opportunities.csv",
    "contact_lake_deduped.csv",
    "football_contacts.csv",
    "discovered_organizations.csv",
    "football_opportunities.csv",
    "athlete_manual_review_targets.csv",
    "athlete_best_25_targets.csv",
    "athlete_additional_75_targets.csv",
)


@pytest.fixture(autouse=True)
def _protect_production_outputs():
    backups: dict[Path, bytes | None] = {}
    for name in _PROTECTED_OUTPUTS:
        path = OUTPUTS_DIR / name
        backups[path] = path.read_bytes() if path.exists() else None
    yield
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    for path, data in backups.items():
        if data is None:
            if path.exists():
                path.unlink()
        else:
            path.write_bytes(data)
