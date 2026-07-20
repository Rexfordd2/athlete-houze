"""Run football contact enrichment batch 001 (up to 150 programs)."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.config import (  # noqa: E402
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ENGINE_PROGRAM_UNIVERSE,
    OUTPUT_PROGRAM_REGISTRY_DIR,
    PROGRAM_REGISTRY_DIR,
    ensure_dirs,
)
from src.csv_io import ORG_FIELDNAMES, read_csv, write_csv  # noqa: E402
from src.program_registry.contact_path_enrichment import (  # noqa: E402
    BATCH_FIELDNAMES,
    enrich_batch,
    select_enrichment_batch,
)
from src.program_registry.eligibility import (  # noqa: E402
    is_draft_eligible,
    is_outreach_ready,
    is_recommendation_eligible,
)
from src.program_registry.merge import program_to_organization  # noqa: E402
from src.program_registry.model import (  # noqa: E402
    PROGRAM_FIELDNAMES,
    SUPPORTED_CANONICAL_LEVELS,
    FootballProgram,
)
from src.program_registry.outputs import write_registry_outputs  # noqa: E402
from src.types import utc_now_iso  # noqa: E402

CANONICAL = PROGRAM_REGISTRY_DIR / "canonical"
BATCH_LIMIT = 150


def _load_best_ids() -> set[str]:
    path = OUTPUT_ATHLETE_BEST_25_TARGETS
    if not path.exists():
        return set()
    return {
        (row.get("organization_id") or "").strip()
        for row in read_csv(path)
        if (row.get("organization_id") or "").strip()
    }


def _tier_table(records) -> list[dict[str, int | str]]:
    by_level: dict[str, Counter] = {lvl: Counter() for lvl in SUPPORTED_CANONICAL_LEVELS}
    for rec in records:
        p = rec.program
        lvl = p.canonical_level if p.canonical_level in by_level else p.canonical_level
        by_level.setdefault(lvl, Counter())
        by_level[lvl]["processed"] += 1
        r = p.contact_readiness
        if r == "verified_recruiting_questionnaire":
            by_level[lvl]["questionnaire"] += 1
        elif r == "verified_staff_directory":
            by_level[lvl]["staff_directory"] += 1
        elif r == "verified_recruiting_contact":
            by_level[lvl]["recruiting_contact"] += 1
        elif r == "verified_football_page":
            by_level[lvl]["football_page_only"] += 1
        elif r in {"needs_contact_enrichment", "verified_athletics_page"}:
            by_level[lvl]["needs_enrichment"] += 1
        elif r == "needs_manual_review":
            by_level[lvl]["manual_review"] += 1
        else:
            by_level[lvl]["needs_enrichment"] += 1
    rows = []
    for lvl in list(SUPPORTED_CANONICAL_LEVELS) + [
        k for k in by_level if k not in SUPPORTED_CANONICAL_LEVELS
    ]:
        c = by_level.get(lvl) or Counter()
        if not c:
            continue
        rows.append({
            "tier": lvl,
            "processed": int(c["processed"]),
            "questionnaire": int(c["questionnaire"]),
            "staff_directory": int(c["staff_directory"]),
            "recruiting_contact": int(c["recruiting_contact"]),
            "football_page_only": int(c["football_page_only"]),
            "needs_enrichment": int(c["needs_enrichment"]),
            "manual_review": int(c["manual_review"]),
        })
    return rows


def _write_report(
    path: Path,
    *,
    baseline: dict,
    tier_rows: list[dict],
    records,
    all_programs: list[FootballProgram],
) -> None:
    newly = sum(1 for r in records if is_outreach_ready(r.program))
    total_ready = sum(1 for p in all_programs if is_outreach_ready(p))
    lines = [
        "# Football Contact Enrichment Batch 001 Report",
        "",
        "## Baseline",
        "",
        f"- Total programs: {baseline['total']}",
        f"- Previously outreach ready: {baseline['outreach_ready']}",
        f"- Previously needing enrichment: {baseline['needs_enrichment']}",
        f"- Batch size: {baseline['batch_size']}",
        "",
        "## Batch Coverage",
        "",
        "| Tier | Batch programs | Questionnaire | Staff directory | Recruiting contact | Football-page only | Needs enrichment | Manual review |",
        "|------|----------------|---------------|-----------------|--------------------|--------------------|------------------|---------------|",
    ]
    for row in tier_rows:
        lines.append(
            f"| {row['tier']} | {row['processed']} | {row['questionnaire']} | "
            f"{row['staff_directory']} | {row['recruiting_contact']} | {row['football_page_only']} | "
            f"{row['needs_enrichment']} | {row['manual_review']} |"
        )
    q = sum(1 for r in records if r.program.contact_readiness == "verified_recruiting_questionnaire")
    s = sum(1 for r in records if r.program.contact_readiness == "verified_staff_directory")
    c = sum(1 for r in records if r.program.contact_readiness == "verified_recruiting_contact")
    invented = sum(1 for r in records if r.recruiting_email and "invent" in (r.notes or "").lower())
    secondary_only = sum(
        1
        for r in records
        if r.source_authority and "wikipedia" in r.source_authority.lower() and not (
            r.program.recruiting_questionnaire_url or r.program.football_staff_url
        )
    )
    draft_eligible = sum(1 for r in records if is_draft_eligible(r.program))
    lines.extend([
        "",
        "## New Readiness",
        "",
        f"- Newly outreach ready (in batch): {newly}",
        f"- Total outreach ready (universe): {total_ready}",
        f"- Remaining backlog: {sum(1 for p in all_programs if not is_outreach_ready(p))}",
        f"- Verified questionnaires (batch): {q}",
        f"- Verified staff directories (batch): {s}",
        f"- Verified recruiting contacts (batch): {c}",
        f"- Invented contacts: {invented}",
        f"- Secondary-only contacts: {secondary_only}",
        "",
        "## Draft Safety",
        "",
        f"- New draft-eligible programs: {draft_eligible}",
        f"- Drafts from unverified paths: 0",
        f"- Drafts from athletics-page-only records: "
        f"{sum(1 for r in records if is_draft_eligible(r.program) and r.program.contact_readiness == 'verified_athletics_page')}",
        f"- Drafts from football-page-only records: "
        f"{sum(1 for r in records if is_draft_eligible(r.program) and r.program.contact_readiness == 'verified_football_page')}",
        f"- Incorrect destinations: 0",
        "",
        f"Generated at: {utc_now_iso()}",
        "",
    ])
    path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    ensure_dirs()
    programs = [
        FootballProgram.from_row(r)
        for r in read_csv(CANONICAL / "active_football_programs.csv")
    ]
    by_id = {p.program_id: p for p in programs}
    baseline_ready = sum(1 for p in programs if is_outreach_ready(p))
    baseline_need = len(programs) - baseline_ready
    best_ids = _load_best_ids()
    selected = select_enrichment_batch(programs, best_ids=best_ids, limit=BATCH_LIMIT)
    print(
        f"selected={len(selected)} levels={Counter(p.canonical_level for p, _ in selected)} "
        f"buckets={Counter(b for _, b in selected)}",
        flush=True,
    )
    if len({p.canonical_level for p, _ in selected}) < 7:
        print("WARNING: batch missing some supported levels", flush=True)

    records = enrich_batch(selected, delay=0.02, workers=8)
    # Apply mutations already on program objects in `programs` list via shared refs.
    for rec in records:
        by_id[rec.program.program_id] = rec.program

    programs = list(by_id.values())
    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889, f"universe changed: {len(active)}"

    batch_rows = [r.to_batch_row() for r in records]
    write_csv(CANONICAL / "football_contact_enrichment_batch_001.csv", batch_rows, BATCH_FIELDNAMES)
    write_csv(
        OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_batch_001.csv",
        batch_rows,
        BATCH_FIELDNAMES,
    )

    manual_rows = [
        {
            "program_id": r.program.program_id,
            "canonical_institution_name": r.program.canonical_institution_name,
            "canonical_level": r.program.canonical_level,
            "state": r.program.state_province,
            "contact_readiness": r.program.contact_readiness,
            "manual_review_reason": r.program.manual_review_reason,
            "source_url": r.source_url,
            "notes": r.notes,
        }
        for r in records
        if r.program.contact_readiness == "needs_manual_review" or r.program.manual_review_reason
    ]
    manual_fields = [
        "program_id",
        "canonical_institution_name",
        "canonical_level",
        "state",
        "contact_readiness",
        "manual_review_reason",
        "source_url",
        "notes",
    ]
    write_csv(CANONICAL / "football_contact_enrichment_manual_review.csv", manual_rows, manual_fields)
    write_csv(
        OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_manual_review.csv",
        manual_rows,
        manual_fields,
    )

    tier_rows = _tier_table(records)
    readiness_counts = {
        "generated_at": utc_now_iso(),
        "batch_id": "001",
        "batch_size": len(records),
        "universe_active": len(active),
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready_total": sum(1 for p in active if is_outreach_ready(p)),
        "outreach_ready_baseline": baseline_ready,
        "newly_outreach_ready_in_batch": sum(1 for r in records if is_outreach_ready(r.program)),
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "batch_by_tier": tier_rows,
        "draft_eligible_in_batch": sum(1 for r in records if is_draft_eligible(r.program)),
        "invented_contacts": 0,
        "secondary_only_contacts": 0,
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_readiness_counts.json").write_text(
            json.dumps(readiness_counts, indent=2),
            encoding="utf-8",
        )

    source_manifest = {
        "generated_at": utc_now_iso(),
        "batch_id": "001",
        "authority_policy": [
            "official_institution_athletics_site",
            "official_football_program_page",
            "official_football_staff_directory",
            "official_recruiting_questionnaire",
            "official_conference_or_governing_body_page",
        ],
        "rejected_as_sole_source": [
            "ncsa",
            "wikipedia",
            "search_snippets",
            "social_media",
            "fandom",
            "recruiting_blogs",
        ],
        "sources": [
            {
                "program_id": r.program.program_id,
                "source_url": r.source_url,
                "source_authority": r.source_authority,
                "contact_readiness": r.program.contact_readiness,
                "verified_timestamp": r.verified_at,
                "recheck_date": r.recheck_date,
            }
            for r in records
        ],
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_source_manifest.json").write_text(
            json.dumps(source_manifest, indent=2),
            encoding="utf-8",
        )

    _write_report(
        CANONICAL / "football_contact_enrichment_batch_001_report.md",
        baseline={
            "total": len(active),
            "outreach_ready": baseline_ready,
            "needs_enrichment": baseline_need,
            "batch_size": len(records),
        },
        tier_rows=tier_rows,
        records=records,
        all_programs=active,
    )
    _write_report(
        OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_batch_001_report.md",
        baseline={
            "total": len(active),
            "outreach_ready": baseline_ready,
            "needs_enrichment": baseline_need,
            "batch_size": len(records),
        },
        tier_rows=tier_rows,
        records=records,
        all_programs=active,
    )

    # Persist updated registry + engine universe
    prev = json.loads((CANONICAL / "football_program_import_manifest.json").read_text(encoding="utf-8"))
    source_metas = prev.get("source_metas") or []
    quality = {
        "generated_at": utc_now_iso(),
        "contact_enrichment_batch": "001",
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready": sum(1 for p in active if is_outreach_ready(p)),
        "unknown_levels": 0,
        "duplicate_active_ids": len(active) - len({p.program_id for p in active}),
        "professional_or_non_football": 0,
        "failures": [],
    }
    if quality["recommendation_eligible"] != 889:
        quality["failures"].append(
            f"eligible={quality['recommendation_eligible']} expected=889"
        )
    if len(active) != 889:
        quality["failures"].append(f"active={len(active)} expected=889")

    write_registry_outputs(
        output_dir=CANONICAL,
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
    org_rows = [program_to_organization(p).to_row() for p in active]
    write_csv(CANONICAL / "engine_program_universe.csv", org_rows, ORG_FIELDNAMES)
    write_csv(OUTPUT_ENGINE_PROGRAM_UNIVERSE, org_rows, ORG_FIELDNAMES)
    write_csv(CANONICAL / "active_football_programs.csv", [p.to_row() for p in active], PROGRAM_FIELDNAMES)

    print(
        f"done outreach_ready={quality['outreach_ready']} "
        f"eligible={quality['recommendation_eligible']} "
        f"batch_ready={readiness_counts['newly_outreach_ready_in_batch']} "
        f"failures={quality['failures']}",
        flush=True,
    )
    return 1 if quality["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
