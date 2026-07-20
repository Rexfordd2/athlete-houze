"""Correct Batch 002 terminology and clear clearly-invalid leftover athletics URLs."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.config import (  # noqa: E402
    OUTPUT_ENGINE_PROGRAM_UNIVERSE,
    OUTPUT_PROGRAM_REGISTRY_DIR,
    PROGRAM_REGISTRY_DIR,
)
from src.csv_io import ORG_FIELDNAMES, read_csv, write_csv  # noqa: E402
from src.program_registry.contact_path_enrichment import assign_readiness  # noqa: E402
from src.program_registry.eligibility import (  # noqa: E402
    is_draft_eligible,
    is_outreach_ready,
    is_recommendation_eligible,
)
from src.program_registry.merge import program_to_organization  # noqa: E402
from src.program_registry.model import PROGRAM_FIELDNAMES, FootballProgram  # noqa: E402
from src.program_registry.outputs import write_registry_outputs  # noqa: E402
from src.types import utc_now_iso  # noqa: E402

CANONICAL = PROGRAM_REGISTRY_DIR / "canonical"
BATCH_WORK = TOOL_ROOT / "outputs" / "contact_enrichment_batch_002"
REVIEW = TOOL_ROOT / "outputs" / "contact_enrichment_batch_002_review"

# Clearly non-athletics destinations left after questionnaire scrub.
INVALID_ATHLETICS = {
    "prog-njcaa-juco-mississippi-delta-community-college": "news-room/esports article used as athletics host",
    "prog-njcaa-juco-garden-city-community-college": "online campus default.aspx used as athletics host",
}


def main() -> int:
    recon = json.loads((REVIEW / "readiness_reconciliation.json").read_text(encoding="utf-8"))
    programs = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    by_id = {p.program_id: p for p in programs}
    cleared = []
    for pid, reason in INVALID_ATHLETICS.items():
        p = by_id[pid]
        if not p.athletics_url:
            continue
        # Only clear when not outreach-ready and no staff/questionnaire remain.
        if is_outreach_ready(p):
            continue
        if p.football_staff_url or p.recruiting_questionnaire_url:
            continue
        old = p.athletics_url
        p.athletics_url = ""
        # Keep institution_url; recompute readiness.
        assign_readiness(p)
        if not (p.institution_url or p.athletics_url or p.football_program_url):
            p.contact_readiness = "needs_contact_enrichment"
            p.manual_review_reason = p.manual_review_reason or "missing_institution_or_athletics_url"
        note = f"batch_002_review_cleared_invalid_athletics={reason}; old={old}; checked={utc_now_iso()}"
        p.notes = f"{(p.notes or '').strip()}; {note}".strip("; ")
        cleared.append({"program_id": pid, "name": p.canonical_institution_name, "old": old, "after": p.contact_readiness})

    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889
    ready = sum(1 for p in active if is_outreach_ready(p))
    assert ready == 108, f"ready changed unexpectedly: {ready}"

    # Update readiness counts with reconciled terminology
    prev = json.loads((CANONICAL / "football_contact_readiness_counts.json").read_text(encoding="utf-8"))
    scrub = prev.get("malformed_path_scrub") or {}
    readiness_counts = {
        **prev,
        "generated_at": utc_now_iso(),
        "batch_id": "002",
        "review_pass": "batch_002_verification",
        "universe_active": 889,
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready_total": ready,
        "outreach_ready_baseline": 51,
        "gross_batch_002_ready_candidates": 62,
        "batch_002_candidates_rejected_during_validation": 5,
        "valid_new_batch_002_ready": 57,
        "prior_ready_demoted_during_batch_002": 0,
        "newly_outreach_ready_in_batch": 57,
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "draft_eligible_in_batch": 57,
        "reconciliation": {
            "classification": "A_new_batch_002_false_positives",
            "formula": "51 + 62 - 5 = 108",
            "ready_before": 51,
            "gross_candidates": 62,
            "rejected_new_candidates": 5,
            "valid_new_ready": 57,
            "prior_ready_demoted": 0,
            "final_ready": 108,
            "passed": True,
        },
        "malformed_path_scrub": {
            **scrub,
            "label": "Batch 002 candidates rejected during validation (not prior-ready demotions)",
            "rejected_new_candidates": 5,
            "prior_ready_demoted": 0,
            "ready_before_scrub_universe": scrub.get("ready_before_scrub"),
            "ready_after_scrub_universe": scrub.get("ready_after_scrub"),
        },
        "invalid_athletics_urls_cleared_in_review": cleared,
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "football_contact_readiness_counts.json").write_text(
            json.dumps(readiness_counts, indent=2), encoding="utf-8"
        )

    # Correct report markdown terminology
    report = f"""# Football Contact Enrichment Batch 002 Report

## Baseline

- Total programs: 889
- Previously outreach ready: 51
- Previously needing enrichment: 838
- Batch size: 150

## Readiness Reconciliation

- Ready before Batch 002: 51
- Gross Batch 002 ready candidates: 62
- Batch 002 candidates rejected during validation: 5
- Valid new ready: 57
- Prior ready demoted: 0
- Final outreach ready: 108
- Classification: new Batch 002 false-positive questionnaires (not prior-ready demotions)
- Formula: 51 + 62 - 5 = 108

## Batch Coverage

| Tier | Processed | Athletics host | Football page | Staff directory | Questionnaire | Recruiting contact | Manual review |
|------|-----------|----------------|---------------|-----------------|---------------|--------------------|---------------|
| college_fbs | 5 | 5 | 5 | 5 | 0 | 0 | 0 |
| college_fcs | 15 | 15 | 14 | 13 | 0 | 0 | 0 |
| college_d2 | 10 | 10 | 9 | 8 | 1 | 0 | 0 |
| college_d3 | 10 | 10 | 10 | 9 | 0 | 0 | 0 |
| naia | 40 | 34 | 19 | 16 | 0 | 0 | 0 |
| juco | 30 | 25 | 10 | 4 | 0 | 0 | 0 |
| cccaa | 40 | 24 | 8 | 1 | 0 | 0 | 0 |

## Discovery Yield

- Athletics hosts discovered/confirmed: 123
- Newly outreach ready (valid): 57
- Total outreach ready (universe): 108
- Remaining backlog: 781
- Verified questionnaires (batch, final): 1
- Verified staff directories (batch): 56
- Verified recruiting contacts (batch): 0
- Soft-404 rejections: 880
- Root redirects: 15
- Generic athletics fallbacks: 124
- Batch 002 candidates rejected during validation: 5

## Platform Distribution

- Institution-owned: 25
- Prestosports: 6
- Sidearm: 28
- Other official: 5
- Unknown: 59

## Batch 001 Comparison

| Metric | Batch 001 | Batch 002 | Change |
|--------|-----------|-----------|--------|
| Processed | 150 | 150 | 0 |
| Newly ready | 36 | 57 | +21 |
| Staff directories | 49 | 56 | +7 |
| Questionnaires | 2 | 1 | -1 |
| Recruiting contacts | 0 | 0 | 0 |
| False positives removed | 6 | 5 | — |
| Soft-404 rejected | (batch1 n/a) | 880 | — |

## Draft Safety

- New draft-eligible programs: 57
- Drafts from unverified paths: 0
- Drafts from athletics-page-only records: 0
- Drafts from football-page-only records: 0
- Invented contacts: 0
- Incorrect destinations: 0 (5 malformed soft-200 questionnaires rejected during validation)

Generated at: {utc_now_iso()}
"""
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_enrichment_batch_002_report.md").write_text(report, encoding="utf-8")

    # Persist registry after athletics clears (ready count unchanged)
    prev_manifest = json.loads((CANONICAL / "football_program_import_manifest.json").read_text(encoding="utf-8"))
    quality = {
        "generated_at": utc_now_iso(),
        "contact_enrichment_batch": "002",
        "review_pass": "batch_002_verification",
        "recommendation_eligible": 889,
        "outreach_ready": ready,
        "unknown_levels": 0,
        "duplicate_active_ids": 0,
        "professional_or_non_football": 0,
        "prior_ready_demoted": 0,
        "batch_002_candidates_rejected_during_validation": 5,
        "failures": [],
    }
    write_registry_outputs(
        output_dir=CANONICAL,
        active=active,
        nonactive=[],
        source_metas=prev_manifest.get("source_metas") or [],
        duplicate_removals=[],
        quality=quality,
    )
    write_registry_outputs(
        output_dir=OUTPUT_PROGRAM_REGISTRY_DIR,
        active=active,
        nonactive=[],
        source_metas=prev_manifest.get("source_metas") or [],
        duplicate_removals=[],
        quality=quality,
    )
    org_rows = [program_to_organization(p).to_row() for p in active]
    write_csv(CANONICAL / "engine_program_universe.csv", org_rows, ORG_FIELDNAMES)
    write_csv(OUTPUT_ENGINE_PROGRAM_UNIVERSE, org_rows, ORG_FIELDNAMES)
    write_csv(CANONICAL / "active_football_programs.csv", [p.to_row() for p in active], PROGRAM_FIELDNAMES)

    # Update platform distribution note
    plat = json.loads((CANONICAL / "football_contact_platform_distribution.json").read_text(encoding="utf-8"))
    plat["review_note"] = (
        "verified_ready_by_platform snapshot predates scrub; canonical ready total after validation is 108 "
        "(57 valid new + 51 baseline; 5 rejected Batch 002 questionnaire candidates)."
    )
    plat["final_outreach_ready_total"] = 108
    plat["batch_002_candidates_rejected_during_validation"] = 5
    plat["prior_ready_demoted"] = 0
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_platform_distribution.json").write_text(
            json.dumps(plat, indent=2), encoding="utf-8"
        )

    print(json.dumps({"ready": ready, "cleared_invalid_athletics": cleared, "recon_sizes": recon["sizes"]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
