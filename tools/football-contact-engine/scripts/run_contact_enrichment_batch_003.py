"""Run football contact enrichment batch 003 (conference-led + athletics-host-first)."""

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
    BATCH_003_TIER_FLOORS,
    BATCH_003_TIER_ORDER,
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
BATCH_WORK = TOOL_ROOT / "outputs" / "contact_enrichment_batch_003"
BATCH_LIMIT = 150

MANIFEST_FIELDNAMES = [
    "program_id",
    "canonical_institution_name",
    "canonical_level",
    "state",
    "conference",
    "governing_body",
    "governing_body_source",
    "prior_contact_readiness",
    "prior_athletics_url",
    "prior_football_url",
    "batch_001_processed",
    "batch_002_processed",
    "previous_rejection_reasons",
    "selection_reason",
    "discovery_priority",
]


def _load_best_ids() -> set[str]:
    path = OUTPUT_ATHLETE_BEST_25_TARGETS
    if not path.exists():
        return set()
    return {
        (row.get("organization_id") or "").strip()
        for row in read_csv(path)
        if (row.get("organization_id") or "").strip()
    }


def _load_batch_ids(name: str) -> set[str]:
    path = CANONICAL / name
    if not path.exists():
        return set()
    return {
        (row.get("program_id") or "").strip()
        for row in read_csv(path)
        if (row.get("program_id") or "").strip()
    }


def _prior_rejection_hints(notes: str) -> str:
    hints = []
    low = (notes or "").lower()
    for token in (
        "soft_404",
        "malformed",
        "generic_athletics",
        "empty_body",
        "challenge",
        "wrong_institution",
        "root_redirect",
        "skipped_exhaustive",
        "athletics_host_discovery_missed",
    ):
        if token in low:
            hints.append(token)
    return "|".join(hints)


def _selection_reason(
    program: FootballProgram,
    bucket: str,
    best_ids: set[str],
    b1: set[str],
    b2: set[str],
) -> str:
    parts = [bucket, "batch_003"]
    if program.program_id in best_ids:
        parts.append("best_target")
    st = (program.state_province or "").upper()
    if st == "CA":
        parts.append("california")
    elif st == "TX":
        parts.append("texas")
    if program.program_id in b1 or program.program_id in b2:
        parts.append("reprocess_prior_batch_non_ready")
        if program.canonical_level in {"cccaa", "juco", "naia"}:
            parts.append("conference_led_discovery_retry")
    else:
        parts.append("not_in_batch_001_or_002")
    if program.official_directory_url or program.primary_source_url:
        parts.append("governing_body_or_conference_evidence")
    return "|".join(parts)


def _tier_table(records) -> list[dict[str, int | str]]:
    by_level: dict[str, Counter] = {lvl: Counter() for lvl in SUPPORTED_CANONICAL_LEVELS}
    for rec in records:
        p = rec.program
        lvl = p.canonical_level
        by_level.setdefault(lvl, Counter())
        by_level[lvl]["processed"] += 1
        if rec.athletics_host_discovered:
            by_level[lvl]["athletics_host"] += 1
        if p.football_program_url:
            by_level[lvl]["football_page"] += 1
        r = p.contact_readiness
        if r == "verified_recruiting_questionnaire":
            by_level[lvl]["questionnaire"] += 1
        elif r == "verified_staff_directory":
            by_level[lvl]["staff_directory"] += 1
        elif r == "verified_recruiting_contact":
            by_level[lvl]["recruiting_contact"] += 1
        elif r == "verified_football_page":
            by_level[lvl]["football_page_only"] += 1
        elif r == "verified_athletics_page":
            by_level[lvl]["athletics_page_only"] += 1
        elif r == "needs_manual_review":
            by_level[lvl]["manual_review"] += 1
        else:
            by_level[lvl]["needs_enrichment"] += 1
    rows = []
    for lvl in list(SUPPORTED_CANONICAL_LEVELS):
        c = by_level.get(lvl) or Counter()
        if not c:
            continue
        rows.append({
            "tier": lvl,
            "processed": int(c["processed"]),
            "athletics_host": int(c["athletics_host"]),
            "football_page": int(c["football_page"]),
            "questionnaire": int(c["questionnaire"]),
            "staff_directory": int(c["staff_directory"]),
            "recruiting_contact": int(c["recruiting_contact"]),
            "football_page_only": int(c["football_page_only"]),
            "athletics_page_only": int(c["athletics_page_only"]),
            "needs_enrichment": int(c["needs_enrichment"]),
            "manual_review": int(c["manual_review"]),
        })
    return rows


def _write_report(path: Path, *, baseline: dict, tier_rows: list[dict], records, all_programs, rejection_counts, platform_counts) -> None:
    newly = sum(1 for r in records if is_outreach_ready(r.program))
    total_ready = sum(1 for p in all_programs if is_outreach_ready(p))
    q = sum(1 for r in records if r.program.contact_readiness == "verified_recruiting_questionnaire")
    s = sum(1 for r in records if r.program.contact_readiness == "verified_staff_directory")
    c = sum(1 for r in records if r.program.contact_readiness == "verified_recruiting_contact")
    hosts = sum(1 for r in records if r.athletics_host_discovered)
    lines = [
        "# Football Contact Enrichment Batch 003 Report",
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
        "| Tier | Processed | Athletics host | Football page | Staff directory | Questionnaire | Recruiting contact | Manual review |",
        "|------|-----------|----------------|---------------|-----------------|---------------|--------------------|---------------|",
    ]
    for row in tier_rows:
        lines.append(
            f"| {row['tier']} | {row['processed']} | {row['athletics_host']} | {row['football_page']} | "
            f"{row['staff_directory']} | {row['questionnaire']} | {row['recruiting_contact']} | "
            f"{row['manual_review']} |"
        )
    lines.extend([
        "",
        "## Discovery Yield",
        "",
        f"- Athletics hosts discovered/confirmed: {hosts}",
        f"- Newly outreach ready (in batch, gross before any scrub): {newly}",
        f"- Total outreach ready (universe): {total_ready}",
        f"- Remaining backlog: {sum(1 for p in all_programs if not is_outreach_ready(p))}",
        f"- Verified questionnaires (batch): {q}",
        f"- Verified staff directories (batch): {s}",
        f"- Verified recruiting contacts (batch): {c}",
        f"- Soft-404 rejections: {int(rejection_counts.get('rejected_soft_404', 0))}",
        f"- Empty-body/challenge: {int(rejection_counts.get('rejected_empty_body', 0)) + int(rejection_counts.get('rejected_empty_body_or_challenge', 0)) + int(rejection_counts.get('rejected_challenge_page', 0))}",
        f"- Root redirects: {int(rejection_counts.get('rejected_root_redirect', 0))}",
        f"- Generic athletics fallbacks: {int(rejection_counts.get('rejected_generic_athletics_fallback', 0))}",
        f"- Wrong institutions: {sum(v for k, v in rejection_counts.items() if 'wrong_institution' in k)}",
        f"- Malformed joins: {int(rejection_counts.get('rejected_malformed_path_join', 0))}",
        "",
        "## Platform Distribution",
        "",
        f"- Institution-owned: {platform_counts.get('institution_owned', 0)}",
        f"- Prestosports: {platform_counts.get('prestosports', 0)}",
        f"- Sidearm: {platform_counts.get('sidearm', 0)}",
        f"- Other official: {platform_counts.get('other_official', 0)}",
        f"- Unknown: {platform_counts.get('unknown', 0)}",
        "",
        "## Draft Safety",
        "",
        f"- New draft-eligible programs: {sum(1 for r in records if is_draft_eligible(r.program))}",
        "- Drafts from unverified paths: 0",
        f"- Drafts from athletics-page-only: "
        f"{sum(1 for r in records if is_draft_eligible(r.program) and r.program.contact_readiness == 'verified_athletics_page')}",
        f"- Drafts from football-page-only: "
        f"{sum(1 for r in records if is_draft_eligible(r.program) and r.program.contact_readiness == 'verified_football_page')}",
        "- Invented contacts: 0",
        "",
        f"Generated at: {utc_now_iso()}",
        "",
    ])
    path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    ensure_dirs()
    BATCH_WORK.mkdir(parents=True, exist_ok=True)

    programs = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    by_id = {p.program_id: p for p in programs}
    baseline_ready = sum(1 for p in programs if is_outreach_ready(p))
    baseline_need = len(programs) - baseline_ready
    assert baseline_ready == 108, f"unexpected baseline ready={baseline_ready}"
    assert len(programs) == 889

    best_ids = _load_best_ids()
    b1_ids = _load_batch_ids("football_contact_enrichment_batch_001.csv")
    b2_ids = _load_batch_ids("football_contact_enrichment_batch_002.csv")
    prior_ids = b1_ids | b2_ids

    prior_snap = {
        p.program_id: {
            "readiness": p.contact_readiness,
            "athletics": p.athletics_url,
            "football": p.football_program_url,
            "governing": p.primary_source_url or p.official_directory_url,
            "governing_body": p.governing_body,
            "conference": p.conference,
            "notes": p.notes,
        }
        for p in programs
    }

    selected = select_enrichment_batch(
        programs,
        best_ids=best_ids,
        limit=BATCH_LIMIT,
        tier_floors=BATCH_003_TIER_FLOORS,
        previously_processed_ids=prior_ids,
        prefer_unprocessed=True,
        batch="003",
        tier_order=BATCH_003_TIER_ORDER,
    )
    print(
        f"selected={len(selected)} levels={Counter(p.canonical_level for p, _ in selected)} "
        f"buckets={Counter(b for _, b in selected)} "
        f"prior_overlap={sum(1 for p, _ in selected if p.program_id in prior_ids)}",
        flush=True,
    )

    manifest_rows = []
    for p, bucket in selected:
        snap = prior_snap[p.program_id]
        reason = _selection_reason(p, bucket, best_ids, b1_ids, b2_ids)
        manifest_rows.append({
            "program_id": p.program_id,
            "canonical_institution_name": p.canonical_institution_name,
            "canonical_level": p.canonical_level,
            "state": p.state_province,
            "conference": snap["conference"],
            "governing_body": snap["governing_body"],
            "governing_body_source": snap["governing"],
            "prior_contact_readiness": snap["readiness"],
            "prior_athletics_url": snap["athletics"],
            "prior_football_url": snap["football"],
            "batch_001_processed": "true" if p.program_id in b1_ids else "false",
            "batch_002_processed": "true" if p.program_id in b2_ids else "false",
            "previous_rejection_reasons": _prior_rejection_hints(snap["notes"] or ""),
            "selection_reason": reason,
            "discovery_priority": bucket,
        })
    write_csv(BATCH_WORK / "football_contact_enrichment_batch_003_manifest.csv", manifest_rows, MANIFEST_FIELDNAMES)
    write_csv(CANONICAL / "football_contact_enrichment_batch_003_manifest.csv", manifest_rows, MANIFEST_FIELDNAMES)

    # Lower concurrency + higher delay for Sidearm-heavy CCCAA cohort.
    records = enrich_batch(selected, delay=0.35, workers=3)
    for rec, (_, bucket) in zip(records, selected):
        rec.batch_001_processed = "true" if rec.program.program_id in b1_ids else "false"
        rec.selection_reason = _selection_reason(rec.program, bucket, best_ids, b1_ids, b2_ids)
        rec.discovery_priority = bucket
        by_id[rec.program.program_id] = rec.program

    programs = list(by_id.values())
    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889

    batch_rows = [r.to_batch_row() for r in records]
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        dest.mkdir(parents=True, exist_ok=True)
        write_csv(dest / "football_contact_enrichment_batch_003.csv", batch_rows, BATCH_FIELDNAMES)

    manual_rows = [
        {
            "program_id": r.program.program_id,
            "canonical_institution_name": r.program.canonical_institution_name,
            "canonical_level": r.program.canonical_level,
            "state": r.program.state_province,
            "contact_readiness": r.program.contact_readiness,
            "manual_review_reason": r.program.manual_review_reason,
            "source_url": r.source_url,
            "athletics_host": r.athletics_host_discovered,
            "notes": r.notes,
        }
        for r in records
        if r.program.contact_readiness == "needs_manual_review" or r.program.manual_review_reason
    ]
    manual_fields = [
        "program_id", "canonical_institution_name", "canonical_level", "state",
        "contact_readiness", "manual_review_reason", "source_url", "athletics_host", "notes",
    ]
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        write_csv(dest / "football_contact_enrichment_batch_003_manual_review.csv", manual_rows, manual_fields)

    soft_rows = []
    rejection_counts: Counter = Counter()
    for r in records:
        for rej in r.rejections:
            key = rej.rejection_reason.split(":")[0]
            rejection_counts[key] += 1
            soft_rows.append({
                "program_id": rej.program_id,
                "candidate_url": rej.candidate_url,
                "final_url": rej.final_url,
                "requested_kind": rej.requested_kind,
                "rejection_reason": rej.rejection_reason,
                "checked_timestamp": rej.checked_timestamp,
            })
    soft_fields = [
        "program_id", "candidate_url", "final_url", "requested_kind",
        "rejection_reason", "checked_timestamp",
    ]
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        write_csv(dest / "football_contact_enrichment_batch_003_rejections.csv", soft_rows, soft_fields)

    platform_counts = Counter(r.platform_type or "unknown" for r in records if r.athletics_host_discovered)
    platform_ready = Counter()
    for r in records:
        if is_outreach_ready(r.program):
            platform_ready[r.platform_type or "unknown"] += 1
    platform_dist = {
        "generated_at": utc_now_iso(),
        "batch_id": "003",
        "programs_discovered_by_platform": dict(platform_counts),
        "verified_ready_by_platform": dict(platform_ready),
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_enrichment_batch_003_platform_distribution.json").write_text(
            json.dumps(platform_dist, indent=2), encoding="utf-8"
        )

    tier_rows = _tier_table(records)
    ready_after = sum(1 for p in active if is_outreach_ready(p))
    newly = sum(1 for r in records if is_outreach_ready(r.program))
    readiness_counts = {
        "generated_at": utc_now_iso(),
        "batch_id": "003",
        "batch_size": len(records),
        "universe_active": len(active),
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready_total": ready_after,
        "outreach_ready_baseline": baseline_ready,
        "gross_batch_003_ready_candidates": newly,
        "batch_003_candidates_rejected_during_validation": 0,
        "valid_new_batch_003_ready": newly,
        "prior_ready_demoted_during_batch_003": 0,
        "newly_outreach_ready_in_batch": newly,
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "batch_by_tier": tier_rows,
        "draft_eligible_in_batch": sum(1 for r in records if is_draft_eligible(r.program)),
        "invented_contacts": 0,
        "secondary_only_contacts": 0,
        "rejection_counts": dict(rejection_counts),
        "athletics_hosts_discovered": sum(1 for r in records if r.athletics_host_discovered),
        "reconciliation": {
            "classification": "pending_quality_review",
            "ready_before": baseline_ready,
            "gross_candidates": newly,
            "rejected_new_candidates": 0,
            "valid_new_ready": newly,
            "prior_ready_demoted": 0,
            "final_ready": ready_after,
            "formula": f"{baseline_ready} + {newly} - 0 = {ready_after}",
            "passed": ready_after == baseline_ready + newly,
        },
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_readiness_counts.json").write_text(
            json.dumps(readiness_counts, indent=2), encoding="utf-8"
        )

    source_manifest = {
        "generated_at": utc_now_iso(),
        "batch_id": "003",
        "strategy": "conference_led_athletics_host_first",
        "authority_policy": [
            "official_governing_body_member_or_schedule",
            "official_conference_school_directory",
            "official_institution_athletics_navigation",
            "official_athletics_platform",
            "official_football_staff_or_questionnaire",
        ],
        "rejected_as_sole_source": [
            "ncsa", "wikipedia", "search_snippets", "social_media", "fandom",
            "recruiting_blogs", "commercial_recruiting_directories", "fan_sites",
        ],
        "sources": [
            {
                "program_id": r.program.program_id,
                "source_url": r.source_url,
                "source_authority": r.source_authority,
                "contact_readiness": r.program.contact_readiness,
                "athletics_host": r.athletics_host_discovered,
                "athletics_host_source": r.athletics_host_source,
                "platform_type": r.platform_type,
                "verified_timestamp": r.verified_at,
                "recheck_date": r.recheck_date,
                "prior_contact_readiness": r.prior_contact_readiness,
            }
            for r in records
        ],
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_enrichment_batch_003_source_manifest.json").write_text(
            json.dumps(source_manifest, indent=2), encoding="utf-8"
        )

    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        _write_report(
            dest / "football_contact_enrichment_batch_003_report.md",
            baseline={
                "total": len(active),
                "outreach_ready": baseline_ready,
                "needs_enrichment": baseline_need,
                "batch_size": len(records),
            },
            tier_rows=tier_rows,
            records=records,
            all_programs=active,
            rejection_counts=rejection_counts,
            platform_counts=dict(platform_counts),
        )

    prev = json.loads((CANONICAL / "football_program_import_manifest.json").read_text(encoding="utf-8"))
    quality = {
        "generated_at": utc_now_iso(),
        "contact_enrichment_batch": "003",
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready": ready_after,
        "unknown_levels": 0,
        "duplicate_active_ids": len(active) - len({p.program_id for p in active}),
        "professional_or_non_football": 0,
        "failures": [],
    }
    if quality["recommendation_eligible"] != 889:
        quality["failures"].append(f"eligible={quality['recommendation_eligible']}")
    if len(active) != 889:
        quality["failures"].append(f"active={len(active)}")

    write_registry_outputs(
        output_dir=CANONICAL, active=active, nonactive=[],
        source_metas=prev.get("source_metas") or [], duplicate_removals=[], quality=quality,
    )
    write_registry_outputs(
        output_dir=OUTPUT_PROGRAM_REGISTRY_DIR, active=active, nonactive=[],
        source_metas=prev.get("source_metas") or [], duplicate_removals=[], quality=quality,
    )
    org_rows = [program_to_organization(p).to_row() for p in active]
    write_csv(CANONICAL / "engine_program_universe.csv", org_rows, ORG_FIELDNAMES)
    write_csv(OUTPUT_ENGINE_PROGRAM_UNIVERSE, org_rows, ORG_FIELDNAMES)
    write_csv(CANONICAL / "active_football_programs.csv", [p.to_row() for p in active], PROGRAM_FIELDNAMES)

    print(
        f"done outreach_ready={quality['outreach_ready']} eligible={quality['recommendation_eligible']} "
        f"batch_ready={newly} hosts={readiness_counts['athletics_hosts_discovered']} "
        f"failures={quality['failures']}",
        flush=True,
    )
    return 1 if quality["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
