"""Write program-registry outputs and coverage reports."""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from ..csv_io import write_csv
from .model import PROGRAM_FIELDNAMES, FootballProgram, SUPPORTED_CANONICAL_LEVELS

LEVEL_SORT_ORDER = {level: idx for idx, level in enumerate(SUPPORTED_CANONICAL_LEVELS)}

SOURCE_FIELDNAMES = [
    "adapter",
    "canonical_level",
    "governing_body",
    "source_url",
    "directory_url",
    "retrieved_at",
    "source_season",
    "official_active_count",
    "official_total_count",
    "provisional_count",
    "reclassifying_count",
    "notes",
]

MANUAL_REVIEW_FIELDNAMES = [
    "program_id",
    "canonical_institution_name",
    "canonical_level",
    "program_status",
    "manual_review_reason",
    "primary_source_url",
    "contact_readiness",
    "notes",
]


def sort_active_programs(programs: list[FootballProgram]) -> list[FootballProgram]:
    return sorted(
        programs,
        key=lambda p: (
            LEVEL_SORT_ORDER.get(p.canonical_level, 99),
            (p.state_province or "").upper(),
            (p.canonical_institution_name or "").lower(),
            p.program_id,
        ),
    )


def write_registry_outputs(
    *,
    output_dir: Path,
    active: list[FootballProgram],
    nonactive: list[FootballProgram],
    source_metas: list[dict[str, Any]],
    duplicate_removals: list[dict[str, str]],
    quality: dict[str, Any],
    engine_availability: dict[str, Any] | None = None,
) -> dict[str, Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    paths: dict[str, Path] = {}

    active_sorted = sort_active_programs(active)
    nonactive_sorted = sort_active_programs(nonactive)

    paths["active"] = output_dir / "active_football_programs.csv"
    write_csv(paths["active"], [p.to_row() for p in active_sorted], PROGRAM_FIELDNAMES)

    paths["nonactive"] = output_dir / "nonactive_football_programs.csv"
    write_csv(paths["nonactive"], [p.to_row() for p in nonactive_sorted], PROGRAM_FIELDNAMES)

    source_rows = []
    for meta in source_metas:
        source_rows.append({
            "adapter": meta.get("adapter", ""),
            "canonical_level": meta.get("canonical_level", ""),
            "governing_body": meta.get("governing_body", meta.get("adapter", "").split("_")[0]),
            "source_url": meta.get("source_url", ""),
            "directory_url": meta.get("directory_url", ""),
            "retrieved_at": meta.get("retrieved_at", ""),
            "source_season": meta.get("source_season", ""),
            "official_active_count": str(meta.get("official_active_count", "")),
            "official_total_count": str(meta.get("official_total_count", "")),
            "provisional_count": str(meta.get("provisional_count", 0)),
            "reclassifying_count": str(meta.get("reclassifying_count", 0)),
            "notes": meta.get("notes", ""),
        })
    paths["sources"] = output_dir / "football_program_sources.csv"
    write_csv(paths["sources"], source_rows, SOURCE_FIELDNAMES)

    review_rows = []
    for p in active_sorted + nonactive_sorted:
        if p.manual_review_reason or p.program_status == "unresolved" or p.contact_readiness == "needs_manual_review":
            review_rows.append({
                "program_id": p.program_id,
                "canonical_institution_name": p.canonical_institution_name,
                "canonical_level": p.canonical_level,
                "program_status": p.program_status,
                "manual_review_reason": p.manual_review_reason,
                "primary_source_url": p.primary_source_url,
                "contact_readiness": p.contact_readiness,
                "notes": p.notes,
            })
    paths["manual_review"] = output_dir / "football_program_manual_review.csv"
    write_csv(paths["manual_review"], review_rows, MANUAL_REVIEW_FIELDNAMES)

    tier_counts = _tier_counts(active_sorted, nonactive_sorted, source_metas)
    paths["tier_counts"] = output_dir / "football_program_tier_counts.json"
    paths["tier_counts"].write_text(json.dumps(tier_counts, indent=2), encoding="utf-8")

    paths["coverage_report"] = output_dir / "football_program_coverage_report.md"
    paths["coverage_report"].write_text(
        _coverage_report_md(active_sorted, nonactive_sorted, source_metas, duplicate_removals, quality, tier_counts),
        encoding="utf-8",
    )

    paths["contact_gap"] = output_dir / "football_program_contact_gap_report.md"
    paths["contact_gap"].write_text(
        _contact_gap_report_md(active_sorted),
        encoding="utf-8",
    )

    manifest = {
        "generated_at": quality.get("generated_at", ""),
        "active_count": len(active_sorted),
        "nonactive_count": len(nonactive_sorted),
        "duplicate_candidates_removed": len(duplicate_removals),
        "supported_levels": list(SUPPORTED_CANONICAL_LEVELS),
        "outputs": {k: str(v.name) for k, v in paths.items()},
        "quality": quality,
        "engine_availability": engine_availability or {},
        "source_metas": source_metas,
    }
    paths["manifest"] = output_dir / "football_program_import_manifest.json"
    paths["manifest"].write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return paths


def _tier_counts(
    active: list[FootballProgram],
    nonactive: list[FootballProgram],
    source_metas: list[dict[str, Any]],
) -> dict[str, Any]:
    official = {m.get("canonical_level"): m for m in source_metas}
    # NCAA emits one meta per division; directories emit one each.
    by_level_official: dict[str, int] = {}
    for meta in source_metas:
        level = meta.get("canonical_level", "")
        by_level_official[level] = by_level_official.get(level, 0) + int(meta.get("official_active_count") or 0)

    active_by = Counter(p.canonical_level for p in active)
    provisional_by = Counter(p.canonical_level for p in nonactive if p.program_status == "provisional")
    reclass_by = Counter(p.canonical_level for p in nonactive if p.program_status == "reclassifying")
    future_by = Counter(p.canonical_level for p in nonactive if p.program_status == "announced_future")
    inactive_by = Counter(
        p.canonical_level
        for p in nonactive
        if p.program_status in {"suspended", "discontinued", "defunct"}
    )
    unresolved_by = Counter(p.canonical_level for p in nonactive if p.program_status == "unresolved")

    out: dict[str, Any] = {"levels": {}, "totals": {}}
    for level in SUPPORTED_CANONICAL_LEVELS:
        reg = active_by.get(level, 0)
        off = by_level_official.get(level, 0)
        out["levels"][level] = {
            "official_active": off,
            "registry_active": reg,
            "difference": reg - off,
            "provisional": provisional_by.get(level, 0),
            "reclassifying": reclass_by.get(level, 0),
            "announced_future": future_by.get(level, 0),
            "inactive": inactive_by.get(level, 0),
            "unresolved": unresolved_by.get(level, 0),
            "football_url": sum(1 for p in active if p.canonical_level == level and p.football_program_url),
            "staff_url": sum(1 for p in active if p.canonical_level == level and p.football_staff_url),
            "athletics_or_institution_url": sum(
                1 for p in active if p.canonical_level == level and (p.athletics_url or p.institution_url)
            ),
            "questionnaire_url": sum(
                1 for p in active if p.canonical_level == level and p.recruiting_questionnaire_url
            ),
            "contact_ready": sum(
                1 for p in active
                if p.canonical_level == level and p.contact_readiness == "verified_recruiting_contact"
            ),
            "needs_enrichment": sum(
                1 for p in active
                if p.canonical_level == level and p.contact_readiness == "needs_contact_enrichment"
            ),
            "manual_review": sum(
                1 for p in active
                if p.canonical_level == level
                and (p.contact_readiness == "needs_manual_review" or bool(p.manual_review_reason))
            ),
        }
    out["totals"] = {
        "official_active": sum(v["official_active"] for v in out["levels"].values()),
        "registry_active": sum(v["registry_active"] for v in out["levels"].values()),
        "source_meta_count": len(source_metas),
        "official_lookup": {k: official.get(k, {}) for k in SUPPORTED_CANONICAL_LEVELS},
    }
    return out


def _coverage_report_md(
    active: list[FootballProgram],
    nonactive: list[FootballProgram],
    source_metas: list[dict[str, Any]],
    duplicate_removals: list[dict[str, str]],
    quality: dict[str, Any],
    tier_counts: dict[str, Any],
) -> str:
    from .eligibility import is_outreach_ready, is_recommendation_eligible

    lines = [
        "# Football Program Coverage Report",
        "",
        f"Generated at: {quality.get('generated_at', '')}",
        "",
        "## Offered Tiers (frozen)",
        "",
        "| UI label | Canonical level | Governing body | Included |",
        "|----------|-----------------|----------------|----------|",
        "| Division I (FBS) | college_fbs | NCAA | yes |",
        "| Division I (FCS) | college_fcs | NCAA | yes |",
        "| Division II | college_d2 | NCAA | yes |",
        "| Division III | college_d3 | NCAA | yes |",
        "| NAIA | naia | NAIA | yes |",
        "| Junior college | juco | NJCAA | yes |",
        "| California community college | cccaa | CCCAA / 3C2A | yes |",
        "",
        "## Final Availability",
        "",
        "| Tier | Active programs | Recommendation eligible | Outreach ready | Needs enrichment |",
        "|------|-----------------|-------------------------|----------------|------------------|",
    ]
    for level in SUPPORTED_CANONICAL_LEVELS:
        tier = [p for p in active if p.canonical_level == level]
        eligible = sum(1 for p in tier if is_recommendation_eligible(p))
        outreach = sum(1 for p in tier if is_outreach_ready(p))
        needs = len(tier) - outreach
        lines.append(f"| {level} | {len(tier)} | {eligible} | {outreach} | {needs} |")
    lines.extend([
        "",
        "## Tier Reconciliation",
        "",
        "| Tier | Official active | Registry active | Difference | Football URL | Staff URL | Contact ready | Manual review |",
        "|------|-----------------|-----------------|------------|--------------|-----------|---------------|---------------|",
    ])
    for level in SUPPORTED_CANONICAL_LEVELS:
        row = tier_counts["levels"][level]
        lines.append(
            f"| {level} | {row['official_active']} | {row['registry_active']} | {row['difference']} | "
            f"{row['football_url']} | {row['staff_url']} | {row['contact_ready']} | {row['manual_review']} |"
        )
    lines.extend([
        "",
        "## Source Metas",
        "",
    ])
    for meta in source_metas:
        lines.append(
            f"- `{meta.get('adapter')}` level=`{meta.get('canonical_level')}` "
            f"season=`{meta.get('source_season')}` retrieved=`{meta.get('retrieved_at')}` "
            f"official_active=`{meta.get('official_active_count')}`"
        )
    lines.extend([
        "",
        "## Quality Gates",
        "",
        f"- Active programs: {len(active)}",
        f"- Nonactive programs: {len(nonactive)}",
        f"- Duplicate candidates removed: {len(duplicate_removals)}",
        f"- Recommendation eligible: {quality.get('recommendation_eligible', sum(1 for p in active if is_recommendation_eligible(p)))}",
        f"- Outreach ready: {quality.get('outreach_ready', sum(1 for p in active if is_outreach_ready(p)))}",
        f"- Unknown levels: {quality.get('unknown_levels', 0)}",
        f"- Missing official source URL: {quality.get('missing_official_source', 0)}",
        f"- Missing source-check timestamp: {quality.get('missing_source_timestamp', 0)}",
        f"- Duplicate active program IDs: {quality.get('duplicate_active_ids', 0)}",
        f"- Professional / non-football leaks: {quality.get('professional_or_non_football', 0)}",
        f"- Secondary-only records: {quality.get('secondary_only', 0)}",
        "",
        "## Remaining Gaps",
        "",
    ])
    gaps = quality.get("gaps") or []
    if not gaps:
        lines.append("- None recorded.")
    else:
        for gap in gaps:
            lines.append(f"- {gap}")
    lines.append("")
    return "\n".join(lines)


def _contact_gap_report_md(active: list[FootballProgram]) -> str:
    by_level: dict[str, Counter] = defaultdict(Counter)
    for p in active:
        by_level[p.canonical_level][p.contact_readiness] += 1
    lines = [
        "# Football Program Contact Gap Report",
        "",
        "Program existence is independent of verified coach contacts.",
        "",
        "| Tier | verified_recruiting_contact | verified_staff_directory | verified_football_page | verified_athletics_page | needs_contact_enrichment | needs_manual_review |",
        "|------|----------------------------|--------------------------|------------------------|-------------------------|--------------------------|---------------------|",
    ]
    keys = [
        "verified_recruiting_contact",
        "verified_staff_directory",
        "verified_football_page",
        "verified_athletics_page",
        "needs_contact_enrichment",
        "needs_manual_review",
    ]
    for level in SUPPORTED_CANONICAL_LEVELS:
        c = by_level.get(level, Counter())
        lines.append("| " + " | ".join([level] + [str(c.get(k, 0)) for k in keys]) + " |")
    lines.append("")
    return "\n".join(lines)
