"""Shadow fixtures for program-registry tier coverage."""

from __future__ import annotations

import csv
from pathlib import Path

from ..athlete_level_taxonomy import (
    PROFESSIONAL_LEVELS,
    derive_athlete_intent,
    is_eligible_for_best_target,
    normalize_opportunity_level,
)
from ..athlete_opportunity_map import build_athlete_opportunity_map
from ..athlete_board import load_engine_data
from ..config import DATA_DIR, OUTPUTS_DIR, ensure_dirs
from ..csv_io import read_csv
from .eligibility import org_is_outreach_ready

FIXTURE_DIR = DATA_DIR / "program_registry" / "fixtures"
SHADOW_OUT = OUTPUTS_DIR / "program_registry" / "shadow"


TIER_FIXTURES = {
    "fbs_only": "college_fbs",
    "fcs_only": "college_fcs",
    "d2_only": "college_d2",
    "d3_only": "college_d3",
    "naia_only": "naia",
    "juco_only": "juco",
    "cccaa_only": "cccaa",
    "generic_college": "college",
}


def _write_fixture(name: str, desired_levels: str) -> Path:
    FIXTURE_DIR.mkdir(parents=True, exist_ok=True)
    path = FIXTURE_DIR / f"{name}.csv"
    fields = [
        "athlete_id", "current_level", "desired_levels", "position", "grad_year",
        "states_regions", "country_preference", "football_type", "radius_miles",
        "urgency", "notes",
    ]
    row = {
        "athlete_id": f"shadow-{name}",
        "current_level": "high_school",
        "desired_levels": desired_levels,
        "position": "WR",
        "grad_year": "2027",
        "states_regions": "",
        "country_preference": "US",
        "football_type": "tackle",
        "radius_miles": "500",
        "urgency": "medium",
        "notes": "program_registry_shadow",
    }
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerow(row)
    return path


def run_tier_shadow() -> dict:
    ensure_dirs()
    SHADOW_OUT.mkdir(parents=True, exist_ok=True)
    orgs, contacts, _opps = load_engine_data()
    report: dict[str, dict] = {}

    for name, level in TIER_FIXTURES.items():
        fixture = _write_fixture(name, level)
        athlete = read_csv(fixture)[0]
        intent = derive_athlete_intent(athlete)

        if level == "college":
            college_set = {
                "college_fbs", "college_fcs", "college_d2", "college_d3",
                "naia", "juco", "cccaa", "club_college",
            }
            universe = [
                o for o in orgs
                if normalize_opportunity_level(o.opportunity_level) in college_set
            ]
        else:
            universe = [
                o for o in orgs
                if normalize_opportunity_level(o.opportunity_level) == level
            ]

        eligible = []
        for o in orgs:
            if not is_eligible_for_best_target(o.opportunity_level, intent)[0]:
                continue
            # Recommendation-eligible requires an official athletics/program path.
            if not (o.website_url or o.football_url or o.staff_url or o.recruiting_url):
                continue
            eligible.append(o)
        outreach_ready = 0
        missing_contact = 0
        for o in eligible:
            org_contacts = [c for c in contacts if c.organization_id == o.organization_id]
            verified = [
                c for c in org_contacts
                if c.verification_status in ("verified_current", "verified_recent") and c.athlete_use_allowed
            ]
            if verified or org_is_outreach_ready(o) or bool(o.staff_url or o.recruiting_url):
                outreach_ready += 1
            else:
                missing_contact += 1

        # Isolate opportunity-map outputs per fixture by using a temp-friendly athlete id
        # and reading the shared outputs after each run.
        stats = build_athlete_opportunity_map(fixture, max_targets=100, include_fallbacks=False)
        best_rows = read_csv(OUTPUTS_DIR / "athlete_best_25_targets.csv")
        add_rows = read_csv(OUTPUTS_DIR / "athlete_additional_75_targets.csv")
        aid = athlete["athlete_id"]
        best = [r for r in best_rows if r.get("athlete_id") == aid]
        additional = [r for r in add_rows if r.get("athlete_id") == aid]

        wrong_best = [
            r for r in best
            if normalize_opportunity_level(r.get("opportunity_level", "")) != level
            and level != "college"
        ]
        if level == "college":
            wrong_best = [
                r for r in best
                if normalize_opportunity_level(r.get("opportunity_level", "")) not in {
                    "college_fbs", "college_fcs", "college_d2", "college_d3",
                    "naia", "juco", "cccaa", "club_college",
                }
            ]
        pro_leaks = [
            r for r in best + additional
            if normalize_opportunity_level(r.get("opportunity_level", "")) in PROFESSIONAL_LEVELS
            or normalize_opportunity_level(r.get("opportunity_level", "")) == "semi_pro"
        ]
        unknown = [
            r for r in best + additional
            if normalize_opportunity_level(r.get("opportunity_level", "")) == "unknown"
        ]
        org_ids = [r.get("organization_id") for r in best + additional]
        duplicates = len(org_ids) - len(set(org_ids))

        report[name] = {
            "desired_levels": level,
            "program_universe": len(universe),
            "recommendation_eligible": len(eligible),
            "outreach_ready": outreach_ready,
            "missing_contact": missing_contact,
            "best_count": len(best),
            "additional_count": len(additional),
            "excluded_wrong_level_in_best": len(wrong_best),
            "professional_leaks": len(pro_leaks),
            "unknown_level_entries": len(unknown),
            "duplicate_entries": duplicates,
            "opportunity_map_stats": stats,
        }

    out_path = SHADOW_OUT / "tier_shadow_report.json"
    import json
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report
