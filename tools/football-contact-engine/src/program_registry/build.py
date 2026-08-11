"""Build complete active football program registry for offered college tiers."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..config import (
    DATA_DIR,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUTS_DIR,
    ensure_dirs,
)
from ..csv_io import read_csv
from ..types import row_to_contact, row_to_org, utc_now_iso
from .adapters import (
    fetch_all_ncaa_football,
    fetch_cccaa_football,
    fetch_naia_football,
    fetch_njcaa_football,
)
from .identity import dedupe_programs
from .merge import apply_contact_enrichment
from .model import SUPPORTED_CANONICAL_LEVELS, FootballProgram
from .outputs import write_registry_outputs

PROGRAM_REGISTRY_DATA_DIR = DATA_DIR / "program_registry"
PROGRAM_REGISTRY_SNAPSHOT_DIR = PROGRAM_REGISTRY_DATA_DIR / "snapshots"
PROGRAM_REGISTRY_OUTPUT_DIR = OUTPUTS_DIR / "program_registry"


class ProgramRegistryQualityError(RuntimeError):
    pass


def _split_active(programs: list[FootballProgram]) -> tuple[list[FootballProgram], list[FootballProgram]]:
    active = [p for p in programs if p.program_status == "active"]
    nonactive = [p for p in programs if p.program_status != "active"]
    return active, nonactive


def run_quality_gates(
    active: list[FootballProgram],
    nonactive: list[FootballProgram],
    *,
    source_metas: list[dict[str, Any]],
    duplicate_removals: list[dict[str, str]],
) -> dict[str, Any]:
    gaps: list[str] = []
    unknown_levels = [p for p in active if p.canonical_level not in SUPPORTED_CANONICAL_LEVELS]
    missing_source = [p for p in active if not p.primary_source_url]
    missing_ts = [p for p in active if not p.source_last_checked_at]
    ids = [p.program_id for p in active]
    dup_ids = len(ids) - len(set(ids))
    secondary_only = [
        p for p in active
        if p.source_authority.startswith("5_") or p.source_authority.startswith("6_")
        or "wikipedia" in (p.primary_source_type or "").lower()
        or "fandom" in (p.primary_source_type or "").lower()
        or "ncsa" in (p.primary_source_type or "").lower()
    ]
    bad_status_in_active = [p for p in active if p.program_status != "active"]
    professional = [
        p for p in active + nonactive
        if p.canonical_level in {"nfl", "cfl", "ufl", "pro", "semi_pro"}
        or "professional" in (p.pathway_family or "").lower()
    ]
    non_football = [p for p in active if (p.football_type or "") not in {"tackle", "both", ""}]

    # Coverage reconciliation gaps (non-zero difference).
    official_by_level: dict[str, int] = {}
    for meta in source_metas:
        level = meta.get("canonical_level", "")
        official_by_level[level] = official_by_level.get(level, 0) + int(meta.get("official_active_count") or 0)
    active_by_level: dict[str, int] = {}
    for p in active:
        active_by_level[p.canonical_level] = active_by_level.get(p.canonical_level, 0) + 1
    for level in SUPPORTED_CANONICAL_LEVELS:
        off = official_by_level.get(level, 0)
        reg = active_by_level.get(level, 0)
        if off and reg != off:
            gaps.append(f"{level}: registry_active={reg} official_active={off} difference={reg - off}")

    quality = {
        "generated_at": utc_now_iso(),
        "unknown_levels": len(unknown_levels),
        "missing_official_source": len(missing_source),
        "missing_source_timestamp": len(missing_ts),
        "duplicate_active_ids": dup_ids,
        "duplicate_candidates_removed": len(duplicate_removals),
        "secondary_only": len(secondary_only),
        "professional_or_non_football": len(professional) + len(non_football),
        "bad_status_in_active": len(bad_status_in_active),
        "provisional": sum(1 for p in nonactive if p.program_status == "provisional"),
        "reclassifying": sum(1 for p in nonactive if p.program_status == "reclassifying"),
        "future": sum(1 for p in nonactive if p.program_status == "announced_future"),
        "inactive": sum(1 for p in nonactive if p.program_status in {"suspended", "discontinued", "defunct"}),
        "unresolved": sum(1 for p in nonactive if p.program_status == "unresolved"),
        "gaps": gaps,
    }

    failures: list[str] = []
    if unknown_levels:
        failures.append(f"unknown_levels={len(unknown_levels)}")
    if missing_source:
        failures.append(f"missing_official_source={len(missing_source)}")
    if missing_ts:
        failures.append(f"missing_source_timestamp={len(missing_ts)}")
    if dup_ids:
        failures.append(f"duplicate_active_ids={dup_ids}")
    if secondary_only:
        failures.append(f"secondary_only={len(secondary_only)}")
    if professional or non_football:
        failures.append("professional_or_non_football_leak")
    if bad_status_in_active:
        failures.append("non_active_status_in_active_set")
    if gaps:
        failures.append("coverage_does_not_reconcile:" + ";".join(gaps))
    quality["failures"] = failures
    return quality


def build_program_registry(
    *,
    output_dir: Path | None = None,
    snapshot_dir: Path | None = None,
    merge_contact_lake: bool = True,
    delay: float = 0.35,
    fail_on_quality: bool = True,
) -> dict[str, Any]:
    ensure_dirs()
    out_dir = output_dir or PROGRAM_REGISTRY_OUTPUT_DIR
    snap_dir = snapshot_dir or PROGRAM_REGISTRY_SNAPSHOT_DIR
    snap_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    all_programs: list[FootballProgram] = []
    source_metas: list[dict[str, Any]] = []

    ncaa_programs, ncaa_metas = fetch_all_ncaa_football(snapshot_dir=snap_dir, delay=delay)
    all_programs.extend(ncaa_programs)
    source_metas.extend(ncaa_metas)

    naia_programs, naia_meta = fetch_naia_football(snapshot_dir=snap_dir, delay=delay)
    all_programs.extend(naia_programs)
    source_metas.append(naia_meta)

    njcaa_programs, njcaa_meta = fetch_njcaa_football(snapshot_dir=snap_dir, delay=delay)
    all_programs.extend(njcaa_programs)
    source_metas.append(njcaa_meta)

    cccaa_programs, cccaa_meta = fetch_cccaa_football(snapshot_dir=snap_dir, delay=delay)
    all_programs.extend(cccaa_programs)
    source_metas.append(cccaa_meta)

    deduped, duplicate_removals = dedupe_programs(all_programs)

    if merge_contact_lake:
        org_rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)
        contact_rows = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
        orgs = [row_to_org(r) for r in org_rows]
        contacts = [row_to_contact(r) for r in contact_rows]
        deduped = apply_contact_enrichment(deduped, orgs, contacts)

    active, nonactive = _split_active(deduped)
    quality = run_quality_gates(
        active, nonactive, source_metas=source_metas, duplicate_removals=duplicate_removals
    )
    paths = write_registry_outputs(
        output_dir=out_dir,
        active=active,
        nonactive=nonactive,
        source_metas=source_metas,
        duplicate_removals=duplicate_removals,
        quality=quality,
    )

    # Persist committed canonical copies under data/ (outputs/ is gitignored).
    data_out = PROGRAM_REGISTRY_DATA_DIR / "canonical"
    data_paths = write_registry_outputs(
        output_dir=data_out,
        active=active,
        nonactive=nonactive,
        source_metas=source_metas,
        duplicate_removals=duplicate_removals,
        quality=quality,
    )
    paths["canonical_data_dir"] = data_out

    # Persist a machine-readable engine universe CSV alongside active registry.
    engine_universe_path = out_dir / "engine_program_universe.csv"
    from ..csv_io import ORG_FIELDNAMES, write_csv
    from .merge import program_to_organization

    universe_rows = [program_to_organization(p).to_row() for p in active]
    write_csv(engine_universe_path, universe_rows, ORG_FIELDNAMES)
    write_csv(data_out / "engine_program_universe.csv", universe_rows, ORG_FIELDNAMES)
    paths["engine_universe"] = engine_universe_path
    paths.update({f"data_{k}": v for k, v in data_paths.items()})

    result = {
        "active_count": len(active),
        "nonactive_count": len(nonactive),
        "duplicate_candidates_removed": len(duplicate_removals),
        "quality": quality,
        "paths": {k: str(v) for k, v in paths.items()},
        "source_metas": source_metas,
    }
    (out_dir / "build_result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")

    if fail_on_quality and quality.get("failures"):
        raise ProgramRegistryQualityError(
            "Program registry quality gates failed: " + "; ".join(quality["failures"])
        )
    return result
