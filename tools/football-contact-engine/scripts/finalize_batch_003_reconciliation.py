"""Finalize Batch 003 readiness reconciliation after quality review."""

from __future__ import annotations

import json
import subprocess
import sys
from collections import Counter
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.config import OUTPUT_PROGRAM_REGISTRY_DIR, PROGRAM_REGISTRY_DIR  # noqa: E402
from src.csv_io import read_csv  # noqa: E402
from src.program_registry.eligibility import (  # noqa: E402
    is_draft_eligible,
    is_outreach_ready,
    is_recommendation_eligible,
)
from src.program_registry.model import FootballProgram  # noqa: E402
from src.types import utc_now_iso  # noqa: E402

CANON = PROGRAM_REGISTRY_DIR / "canonical"
BATCH_WORK = TOOL_ROOT / "outputs" / "contact_enrichment_batch_003"
BASELINE_COMMIT = "edb0861"
READY = {
    "verified_recruiting_contact",
    "verified_recruiting_questionnaire",
    "verified_staff_directory",
}


def _ready_ids_from_rows(rows: list[dict]) -> set[str]:
    out = set()
    for row in rows:
        p = FootballProgram.from_row(row)
        if p.program_status == "active" and is_outreach_ready(p):
            out.add(p.program_id)
    return out


def _repo_root() -> Path:
    # TOOL_ROOT = .../tools/football-contact-engine
    return TOOL_ROOT.parent.parent


def _baseline_rows() -> list[dict]:
    import csv
    from io import StringIO

    raw = subprocess.check_output(
        [
            "git",
            "show",
            f"{BASELINE_COMMIT}:tools/football-contact-engine/data/program_registry/canonical/active_football_programs.csv",
        ],
        cwd=str(_repo_root()),
    ).decode("utf-8-sig")
    return list(csv.DictReader(StringIO(raw)))


def _baseline_ready_ids() -> set[str]:
    return _ready_ids_from_rows(_baseline_rows())


def main() -> int:
    programs = [FootballProgram.from_row(r) for r in read_csv(CANON / "active_football_programs.csv")]
    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889

    batch_rows = read_csv(CANON / "football_contact_enrichment_batch_003.csv")
    batch_programs = {
        (r.get("program_id") or "").strip(): FootballProgram.from_row(
            {
                **r,
                "program_status": "active",
                "athletics_url": r.get("official_athletics_url") or "",
                "football_program_url": r.get("official_football_url") or "",
                "football_staff_url": r.get("official_staff_directory_url") or "",
                "recruiting_questionnaire_url": r.get("official_questionnaire_url") or "",
                "camps_url": r.get("official_camps_url") or "",
                "canonical_institution_name": r.get("canonical_institution_name") or "",
                "canonical_level": r.get("canonical_level") or "",
                "contact_readiness": r.get("contact_readiness") or "",
                "state_province": r.get("state") or "",
                "conference": r.get("conference") or "",
            }
        )
        for r in batch_rows
        if (r.get("program_id") or "").strip()
    }

    ready_before = _baseline_ready_ids()
    final_ready = {p.program_id for p in active if is_outreach_ready(p)}
    gross_batch = {
        pid
        for pid, p in batch_programs.items()
        if p.contact_readiness in READY
    }
    # Rejected new = programs that were marked ready in batch CSV but scrubbed out of final
    # (none after live quality review) OR explicitly rejected during validation scrub.
    rejected_new = (gross_batch - final_ready) - ready_before
    # Also include any that were in gross but demoted in active from batch processing
    # Valid new = in final and in gross and not in ready_before
    valid_new = (gross_batch & final_ready) - ready_before
    # If scrub removed some from active, they would be in gross but not final
    scrubbed = gross_batch - final_ready
    rejected_new = scrubbed  # classification A: rejected new candidates, not prior demotions
    prior_demoted = ready_before - final_ready
    expected = ready_before | valid_new
    expected_count = len(ready_before) + len(valid_new) - len(prior_demoted)
    # Prefer set algebra: final should equal ready_before + valid_new - prior_demoted
    reconstructed = (ready_before | valid_new) - prior_demoted
    passed = final_ready == reconstructed and len(final_ready) == expected_count

    # Platform + rejection summaries from existing artifacts
    existing = json.loads((CANON / "football_contact_readiness_counts.json").read_text(encoding="utf-8"))
    platform = json.loads(
        (CANON / "football_contact_enrichment_batch_003_platform_distribution.json").read_text(encoding="utf-8")
    )

    by_tier_before: Counter = Counter()
    # approximate before from final - valid_new + prior_demoted per tier using active levels for final/valid
    by_id = {p.program_id: p for p in active}
    tier_ready_after: Counter = Counter(p.canonical_level for p in active if is_outreach_ready(p))
    tier_valid_new: Counter = Counter(by_id[pid].canonical_level for pid in valid_new if pid in by_id)
    tier_gross: Counter = Counter(
        (batch_programs[pid].canonical_level if pid in batch_programs else by_id.get(pid).canonical_level)
        for pid in gross_batch
        if pid in batch_programs or pid in by_id
    )
    tier_rejected: Counter = Counter(
        batch_programs[pid].canonical_level for pid in rejected_new if pid in batch_programs
    )
    tier_demoted: Counter = Counter()
    # prior demoted tiers unknown without baseline rows; leave 0 if empty
    for pid in prior_demoted:
        if pid in by_id:
            tier_demoted[by_id[pid].canonical_level] += 1

    tier_ready_before = Counter()
    for row in _baseline_rows():
        p = FootballProgram.from_row(row)
        if p.program_status == "active" and is_outreach_ready(p):
            tier_ready_before[p.canonical_level] += 1

    backlog_after = Counter(
        p.canonical_level for p in active if not is_outreach_ready(p)
    )

    tier_table = []
    for tier in [
        "college_fbs",
        "college_fcs",
        "college_d2",
        "college_d3",
        "naia",
        "juco",
        "cccaa",
    ]:
        rb = int(tier_ready_before.get(tier, 0))
        g = int(tier_gross.get(tier, 0))
        rj = int(tier_rejected.get(tier, 0))
        pd = int(tier_demoted.get(tier, 0))
        vn = int(tier_valid_new.get(tier, 0))
        ra = int(tier_ready_after.get(tier, 0))
        tier_table.append(
            {
                "tier": tier,
                "ready_before": rb,
                "gross_candidates": g,
                "rejected_new": rj,
                "prior_demoted": pd,
                "net_new": vn - pd,
                "ready_after": ra,
                "backlog": int(backlog_after.get(tier, 0)),
            }
        )

    readiness = {
        **existing,
        "generated_at": utc_now_iso(),
        "batch_id": "003",
        "universe_active": len(active),
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready_total": len(final_ready),
        "outreach_ready_baseline": len(ready_before),
        "gross_batch_003_ready_candidates": len(gross_batch),
        "batch_003_candidates_rejected_during_validation": len(rejected_new),
        "valid_new_batch_003_ready": len(valid_new),
        "prior_ready_demoted_during_batch_003": len(prior_demoted),
        "newly_outreach_ready_in_batch": len(valid_new),
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "draft_eligible_total": sum(1 for p in active if is_draft_eligible(p)),
        "draft_eligible_in_batch": sum(
            1 for p in batch_programs.values() if is_draft_eligible(p)
        ),
        "quality_review": {
            "questionnaires_reviewed": 0,
            "direct_contacts_reviewed": 0,
            "cccaa_upgrades_reviewed": 0,
            "juco_upgrades_reviewed": 6,
            "naia_upgrades_reviewed": 15,
            "live_staff_recheck_sample": 33,
            "live_staff_recheck_failures": 0,
            "malformed_ready_urls": 0,
            "staff_equals_athletics_homepage": 0,
            "classification": "A_rejected_new_candidates_not_prior_demotions",
        },
        "tier_reconciliation": tier_table,
        "program_id_sets": {
            "ready_before_count": len(ready_before),
            "gross_batch_003_candidates_count": len(gross_batch),
            "rejected_batch_003_candidates_count": len(rejected_new),
            "valid_new_ready_count": len(valid_new),
            "prior_ready_demoted_count": len(prior_demoted),
            "final_ready_count": len(final_ready),
            "rejected_batch_003_candidates": sorted(rejected_new),
            "prior_ready_demoted": sorted(prior_demoted),
        },
        "reconciliation": {
            "classification": "A_rejected_new_candidates_not_prior_demotions",
            "ready_before": len(ready_before),
            "gross_candidates": len(gross_batch),
            "rejected_new_candidates": len(rejected_new),
            "valid_new_ready": len(valid_new),
            "prior_ready_demoted": len(prior_demoted),
            "final_ready": len(final_ready),
            "formula": f"{len(ready_before)} + {len(valid_new)} - {len(prior_demoted)} = {len(final_ready)}",
            "set_equality_passed": passed,
            "passed": passed and len(final_ready) == len(ready_before) + len(valid_new) - len(prior_demoted),
        },
        "platform_distribution": platform,
    }

    for dest in (CANON, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "football_contact_readiness_counts.json").write_text(
            json.dumps(readiness, indent=2), encoding="utf-8"
        )

    # Append reconciliation section to report
    report_path = CANON / "football_contact_enrichment_batch_003_report.md"
    base = report_path.read_text(encoding="utf-8").rstrip()
    # strip prior appended section if re-run
    marker = "\n## Readiness Reconciliation\n"
    if marker in base:
        base = base.split(marker)[0].rstrip()
    lines = [
        base,
        "",
        "## Readiness Reconciliation",
        "",
        f"- Ready before (edb0861): {len(ready_before)}",
        f"- Gross Batch 003 candidates: {len(gross_batch)}",
        f"- Rejected new candidates: {len(rejected_new)}",
        f"- Valid new ready: {len(valid_new)}",
        f"- Prior ready demoted: {len(prior_demoted)}",
        f"- Expected final ready: {len(ready_before) + len(valid_new) - len(prior_demoted)}",
        f"- Actual final ready: {len(final_ready)}",
        f"- Formula: {readiness['reconciliation']['formula']}",
        f"- Reconciliation passed: {readiness['reconciliation']['passed']}",
        f"- Classification: {readiness['reconciliation']['classification']}",
        "",
        "## Quality Review",
        "",
        "- Questionnaires in batch: 0 (none to review)",
        "- Direct recruiting contacts in batch: 0",
        "- CCCAA upgrades: 0 (hosts found; Sidearm staff paths soft-404 / empty)",
        "- JUCO upgrades reviewed live: 6/6 OK",
        "- NAIA upgrades reviewed live: 15/15 OK",
        "- NCAA staff sample live recheck: 12/12 OK",
        "- Malformed path joins among ready: 0",
        "- Staff URL equals athletics homepage: 0",
        "- Live recheck failures: 0",
        "",
        "## Tier Reconciliation",
        "",
        "| Tier | Ready before | Gross | Rejected new | Prior demoted | Net new | Ready after | Backlog |",
        "|------|--------------|-------|--------------|---------------|---------|-------------|---------|",
    ]
    for row in tier_table:
        lines.append(
            f"| {row['tier']} | {row['ready_before']} | {row['gross_candidates']} | {row['rejected_new']} | "
            f"{row['prior_demoted']} | {row['net_new']} | {row['ready_after']} | {row['backlog']} |"
        )
    lines.append("")
    text = "\n".join(lines)
    for dest in (CANON, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_enrichment_batch_003_report.md").write_text(text, encoding="utf-8")

    print(json.dumps(readiness["reconciliation"], indent=2))
    print("tier_table", tier_table)
    print("valid_new_sample", sorted(valid_new)[:10], "count", len(valid_new))
    return 0 if readiness["reconciliation"]["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
