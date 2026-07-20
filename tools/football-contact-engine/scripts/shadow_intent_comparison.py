"""Shadow comparison: college-intent athlete must not receive professional Top 25 leaks.

Writes redacted aggregate metrics only (no private athlete identities).
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOL_ROOT))

from src.athlete_level_taxonomy import normalize_opportunity_level
from src.athlete_opportunity_map import build_athlete_opportunity_map
from src.config import OUTPUT_ATHLETE_BEST_25_TARGETS, OUTPUTS_DIR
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
    },
    {
        "profile": "hs_college_fcs",
        "row": {
            "athlete_id": "shadow-hs-fcs",
            "athlete_name_optional": "",
            "position": "QB",
            "grad_year": "2027",
            "current_level": "high_school",
            "desired_levels": "college_fcs",
            "states_regions": "TX",
            "country_preference": "US",
            "football_type": "tackle",
            "radius_miles": "250",
            "academic_gpa_optional": "",
            "film_link_optional": "",
            "profile_link_optional": "",
            "urgency": "medium",
            "notes": "",
        },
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

    # Documented pre-fix aggregates from local beta weekly package audit (college_d2 / FCS probes).
    old_baseline = {
        "beta_college_d2_or_fcs_probe_package": {
            "old_professional_leaks": 6,
            "old_level_distribution_sample": {
                "nfl": 2,
                "ufl": 1,
                "semi_pro": 1,
                "developmental_pro": 1,
                "indoor_arena": 1,
                "international_federation": 9,
                "college_fcs": 2,
                "college_fbs": 1,
                "youth": 2,
                "flag_*": 3,
            },
            "note": "Pre-fix best_25 from unconstrained national_fit + grad-year alternatives",
        }
    }

    results = []
    for fixture in FIXTURES:
        csv_path = SHADOW_DIR / f"{fixture['profile']}.csv"
        write_csv(csv_path, [fixture["row"]], list(fixture["row"].keys()))
        stats = build_athlete_opportunity_map(csv_path, max_targets=100, include_fallbacks=True)
        best = [r for r in read_csv(OUTPUT_ATHLETE_BEST_25_TARGETS) if r.get("athlete_id") == fixture["row"]["athlete_id"]]
        levels = _level_counts(best)
        pro = _pro_leaks(best)
        unknown = levels.get("unknown", 0)
        exact = sum(1 for r in best if r.get("level_match_type") == "exact")
        adjacent = sum(1 for r in best if r.get("level_match_type") == "adjacent_same_family")
        results.append({
            "profile": fixture["profile"],
            "desired_levels": fixture["row"]["desired_levels"],
            "new_best_count": len(best),
            "new_professional_leaks": pro,
            "new_unknown_level": unknown,
            "new_exact_level_count": exact,
            "new_adjacent_count": adjacent,
            "new_level_distribution": levels,
            "engine_stats": {
                "best_25": stats.get("best_25"),
                "additional": stats.get("additional"),
                "total_targets": stats.get("total_targets"),
            },
        })
        assert pro == 0, f"professional leak in {fixture['profile']}: {levels}"
        assert unknown == 0, f"unknown in best25 for {fixture['profile']}"

    out = {
        "old_baseline": old_baseline,
        "new_results": results,
    }
    out_path = SHADOW_DIR / "shadow_comparison.json"
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(json.dumps(out, indent=2))
    print(f"Wrote {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
