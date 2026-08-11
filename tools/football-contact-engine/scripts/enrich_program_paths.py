"""Run official path enrichment for NAIA/NJCAA/CCCAA (skip slow NCAA bulk probes)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.config import (  # noqa: E402
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_ENGINE_PROGRAM_UNIVERSE,
    OUTPUT_PROGRAM_REGISTRY_DIR,
    PROGRAM_REGISTRY_DIR,
)
from src.csv_io import ORG_FIELDNAMES, read_csv, write_csv  # noqa: E402
from src.program_registry.eligibility import (  # noqa: E402
    is_outreach_ready,
    is_recommendation_eligible,
)
from src.program_registry.enrichment import enrich_programs  # noqa: E402
from src.program_registry.merge import apply_contact_enrichment, program_to_organization  # noqa: E402
from src.program_registry.model import PROGRAM_FIELDNAMES, FootballProgram  # noqa: E402
from src.program_registry.outputs import write_registry_outputs  # noqa: E402
from src.types import row_to_contact, row_to_org, utc_now_iso  # noqa: E402


def main() -> int:
    canonical = PROGRAM_REGISTRY_DIR / "canonical"
    programs = [FootballProgram.from_row(r) for r in read_csv(canonical / "active_football_programs.csv")]
    missing_before = sum(
        1 for p in programs if not (p.institution_url or p.athletics_url or p.football_program_url)
    )
    print(f"start active={len(programs)} missing_path={missing_before}", flush=True)

    stats = enrich_programs(programs, delay=0.12, enrich_ncaa_football_pages=False)
    print(
        f"enrich updated={stats.updated} unresolved={stats.unresolved} "
        f"football_pages={stats.football_pages_added}",
        flush=True,
    )

    programs = apply_contact_enrichment(
        programs,
        [row_to_org(r) for r in read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)],
        [row_to_contact(r) for r in read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)],
    )
    active = [p for p in programs if p.program_status == "active"]
    eligible = sum(1 for p in active if is_recommendation_eligible(p))
    outreach = sum(1 for p in active if is_outreach_ready(p))
    missing = sum(
        1 for p in active if not (p.institution_url or p.athletics_url or p.football_program_url)
    )
    print(f"eligible={eligible}/{len(active)} outreach={outreach} missing={missing}", flush=True)
    if missing:
        names = [
            p.canonical_institution_name
            for p in active
            if not (p.institution_url or p.athletics_url or p.football_program_url)
        ]
        print("unresolved:", ", ".join(names[:40]), flush=True)

    prev = json.loads((canonical / "football_program_import_manifest.json").read_text(encoding="utf-8"))
    source_metas = prev.get("source_metas") or []
    quality = {
        "generated_at": utc_now_iso(),
        "enrichment_updated": stats.updated,
        "enrichment_unresolved": stats.unresolved,
        "football_pages_added": stats.football_pages_added,
        "recommendation_eligible": eligible,
        "outreach_ready": outreach,
        "missing_official_path": missing,
        "unknown_levels": 0,
        "missing_official_source": sum(1 for p in active if not p.primary_source_url),
        "missing_source_timestamp": sum(1 for p in active if not p.source_last_checked_at),
        "duplicate_active_ids": len(active) - len({p.program_id for p in active}),
        "duplicate_candidates_removed": 0,
        "secondary_only": 0,
        "professional_or_non_football": 0,
        "bad_status_in_active": 0,
        "provisional": 0,
        "reclassifying": 0,
        "future": 0,
        "inactive": 0,
        "unresolved": missing,
        "gaps": (
            [f"missing_official_path={missing}"] if missing else []
        )
        + ([f"eligible={eligible} active={len(active)}"] if eligible != len(active) else []),
        "failures": (
            [f"missing_official_path={missing}"] if missing else []
        )
        + ([f"not_all_eligible:{eligible}/{len(active)}"] if eligible != len(active) else []),
    }
    write_registry_outputs(
        output_dir=canonical,
        active=active,
        nonactive=[],
        source_metas=source_metas,
        duplicate_removals=[],
        quality=quality,
    )
    write_registry_outputs(
        output_dir=OUTPUT_PROGRAM_REGISTRY_DIR,
        active=active,
        nonactive=[],
        source_metas=source_metas,
        duplicate_removals=[],
        quality=quality,
    )
    rows = [program_to_organization(p).to_row() for p in active]
    write_csv(canonical / "engine_program_universe.csv", rows, ORG_FIELDNAMES)
    write_csv(OUTPUT_ENGINE_PROGRAM_UNIVERSE, rows, ORG_FIELDNAMES)
    write_csv(canonical / "active_football_programs.csv", [p.to_row() for p in active], PROGRAM_FIELDNAMES)
    print("failures", quality["failures"], flush=True)
    return 1 if quality["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
