"""Shadow comparison: exact-level Best targets for specific D2 request."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.athlete_level_taxonomy import normalize_opportunity_level
from src.athlete_opportunity_map import build_athlete_opportunity_map
from src.config import (
    OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ATHLETE_OUTREACH_DRAFTS,
    OUTPUT_ATHLETE_PATHWAY_SUMMARY,
    OUTPUTS_DIR,
)
from src.contact_lake import rank_contact_lake
from src.csv_io import read_csv, write_csv
from src.organization_hydration import hydrate_organizations_from_contact_lake
from src.pipeline import write_verified_starter_pack

PRO = frozenset({
    "nfl", "cfl", "ufl", "professional", "developmental_pro", "indoor_arena", "semi_pro",
})

SHADOW_DIR = OUTPUTS_DIR / "intent_shadow"

FIXTURES = [
    {
        "profile": "beta_college_d2",
        "row": {
            "athlete_id": "shadow-beta-college-d2",
            "athlete_name_optional": "",
            "position": "WR",
            "grad_year": "2024",
            "current_level": "college",
            "desired_levels": "college_d2",
            "states_regions": "TX",
            "country_preference": "US",
            "football_type": "tackle",
            "radius_miles": "300",
            "academic_gpa_optional": "",
            "film_link_optional": "",
            "profile_link_optional": "",
            "urgency": "medium",
            "notes": "",
        },
        "best_allowed": {"college_d2"},
    },
    {
        "profile": "hs_generic_college",
        "row": {
            "athlete_id": "shadow-hs-college",
            "athlete_name_optional": "",
            "position": "LB",
            "grad_year": "2026",
            "current_level": "high_school",
            "desired_levels": "college",
            "states_regions": "TX,LA",
            "country_preference": "US",
            "football_type": "tackle",
            "radius_miles": "400",
            "academic_gpa_optional": "3.2",
            "film_link_optional": "",
            "profile_link_optional": "",
            "urgency": "high",
            "notes": "",
        },
        "best_allowed": {
            "college_fbs", "college_fcs", "college_d2", "college_d3",
            "naia", "juco", "cccaa", "club_college",
        },
    },
    {
        "profile": "naia_only",
        "row": {
            "athlete_id": "shadow-naia",
            "athlete_name_optional": "",
            "position": "DB",
            "grad_year": "2027",
            "current_level": "high_school",
            "desired_levels": "naia",
            "states_regions": "TX",
            "country_preference": "US",
            "football_type": "tackle",
            "radius_miles": "300",
            "academic_gpa_optional": "",
            "film_link_optional": "",
            "profile_link_optional": "",
            "urgency": "medium",
            "notes": "",
        },
        "best_allowed": {"naia"},
    },
]


def _level_counts(rows: list[dict[str, str]]) -> dict[str, int]:
    return dict(Counter(normalize_opportunity_level(r.get("opportunity_level", "")) for r in rows))


def _pro_leaks(rows: list[dict[str, str]]) -> int:
    return sum(1 for r in rows if normalize_opportunity_level(r.get("opportunity_level", "")) in PRO)


def main() -> int:
    SHADOW_DIR.mkdir(parents=True, exist_ok=True)
    write_verified_starter_pack(force_overwrite=True)
    hydrate_organizations_from_contact_lake()
    rank_contact_lake()

    results = []
    for fixture in FIXTURES:
        csv_path = SHADOW_DIR / f"{fixture['profile']}.csv"
        write_csv(csv_path, [fixture["row"]], list(fixture["row"].keys()))
        build_athlete_opportunity_map(csv_path, max_targets=100, include_fallbacks=True)
        aid = fixture["row"]["athlete_id"]
        best = [r for r in read_csv(OUTPUT_ATHLETE_BEST_25_TARGETS) if r.get("athlete_id") == aid]
        add = [r for r in read_csv(OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS) if r.get("athlete_id") == aid]
        drafts = [r for r in read_csv(OUTPUT_ATHLETE_OUTREACH_DRAFTS) if r.get("athlete_id") == aid]
        summary = next((r for r in read_csv(OUTPUT_ATHLETE_PATHWAY_SUMMARY) if r.get("athlete_id") == aid), {})

        best_levels = _level_counts(best)
        add_levels = _level_counts(add)
        unselected_in_best = [
            lvl for lvl in best_levels if lvl not in fixture["best_allowed"]
        ]
        assert _pro_leaks(best + add) == 0
        assert not unselected_in_best, unselected_in_best
        assert best_levels.get("unknown", 0) == 0

        best_names = {r.get("organization_name") for r in best}
        for d in drafts:
            assert d.get("organization_name") in best_names

        results.append({
            "profile": fixture["profile"],
            "desired_levels": fixture["row"]["desired_levels"],
            "exact_best_count": len(best),
            "best_level_distribution": best_levels,
            "additional_count": len(add),
            "additional_level_distribution": add_levels,
            "unselected_levels_in_best": unselected_in_best,
            "professional_leaks": _pro_leaks(best + add),
            "draft_count": len(drafts),
            "summary": summary.get("summary", ""),
            "shortfall_from_25": summary.get("shortfall_from_25", ""),
        })

    out_path = SHADOW_DIR / "exact_level_shadow.json"
    out_path.write_text(json.dumps({"results": results}, indent=2), encoding="utf-8")
    print(json.dumps({"results": results}, indent=2))
    print(f"Wrote {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
