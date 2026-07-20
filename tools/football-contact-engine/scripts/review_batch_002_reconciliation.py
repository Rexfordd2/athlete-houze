"""Batch 002 readiness reconciliation at program-ID level."""

from __future__ import annotations

import csv
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.program_registry.eligibility import is_outreach_ready  # noqa: E402
from src.program_registry.model import FootballProgram  # noqa: E402

REPO = TOOL_ROOT.parents[1]
CANONICAL = TOOL_ROOT / "data" / "program_registry" / "canonical"
OUT = TOOL_ROOT / "outputs" / "contact_enrichment_batch_002_review"
READY = {
    "verified_recruiting_contact",
    "verified_recruiting_questionnaire",
    "verified_staff_directory",
}


def git_show_csv(commit: str, relpath: str) -> list[dict[str, str]]:
    proc = subprocess.run(
        ["git", "show", f"{commit}:{relpath}"],
        cwd=REPO,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=True,
    )
    # Strip BOM if present
    text = proc.stdout.lstrip("\ufeff")
    return list(csv.DictReader(text.splitlines()))


def load_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def ready_ids(rows: list[dict[str, str]]) -> set[str]:
    out: set[str] = set()
    for r in rows:
        readiness = (r.get("contact_readiness") or "").strip()
        if readiness in READY:
            out.add((r.get("program_id") or "").strip())
    return {x for x in out if x}


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    before_rows = git_show_csv(
        "e17b1f3",
        "tools/football-contact-engine/data/program_registry/canonical/active_football_programs.csv",
    )
    after_rows = load_csv(CANONICAL / "active_football_programs.csv")
    batch_rows = load_csv(CANONICAL / "football_contact_enrichment_batch_002.csv")
    demote_path = TOOL_ROOT / "outputs" / "contact_enrichment_batch_002" / "batch_002_malformed_demotions.json"
    demotions = json.loads(demote_path.read_text(encoding="utf-8")) if demote_path.exists() else []

    ready_before = ready_ids(before_rows)
    ready_after = ready_ids(after_rows)
    batch_ids = {(r.get("program_id") or "").strip() for r in batch_rows if r.get("program_id")}

    # Gross Batch 002 ready candidates = programs in batch that were ready at some point
    # during batch before scrub. Reconstruct from demotion before-state + current batch ready.
    demoted_ids = {(d.get("program_id") or "").strip() for d in demotions if d.get("program_id")}
    # Current valid new ready in batch
    batch_ready_now = {
        (r.get("program_id") or "").strip()
        for r in batch_rows
        if (r.get("contact_readiness") or "") in READY
    }
    # Gross = currently ready in batch + scrubbed that were ready before scrub
    gross_candidates = set(batch_ready_now) | demoted_ids
    # Rejected = demotions that were NEW (not in ready_before)
    rejected_new = {pid for pid in demoted_ids if pid not in ready_before}
    rejected_prior = {pid for pid in demoted_ids if pid in ready_before}
    valid_new = ready_after - ready_before
    # Also check if any demoted were in valid_new path incorrectly
    prior_demoted = ready_before - ready_after
    # Final
    expected = (ready_before | valid_new) - prior_demoted

    # Overlaps
    report = {
        "ready_before_batch_002": sorted(ready_before),
        "gross_batch_002_ready_candidates": sorted(gross_candidates),
        "rejected_batch_002_candidates": sorted(rejected_new),
        "rejected_that_were_prior_ready": sorted(rejected_prior),
        "valid_new_batch_002_ready": sorted(valid_new),
        "prior_ready_demoted_during_batch_002": sorted(prior_demoted),
        "final_ready_set": sorted(ready_after),
        "sizes": {
            "ready_before": len(ready_before),
            "gross_candidates": len(gross_candidates),
            "rejected_new": len(rejected_new),
            "rejected_prior": len(rejected_prior),
            "valid_new": len(valid_new),
            "prior_demoted": len(prior_demoted),
            "final_ready": len(ready_after),
            "batch_size": len(batch_ids),
            "batch_ready_now": len(batch_ready_now),
        },
        "overlaps": {
            "rejected_intersect_ready_before": sorted(rejected_new & ready_before),
            "rejected_intersect_final_ready": sorted(rejected_new & ready_after),
            "valid_new_intersect_ready_before": sorted(valid_new & ready_before),
            "gross_minus_valid_minus_rejected": sorted(gross_candidates - valid_new - rejected_new - rejected_prior),
            "expected_final_minus_actual": sorted(expected - ready_after),
            "actual_minus_expected_final": sorted(ready_after - expected),
        },
        "arithmetic_check": {
            "formula": "51 + 62 - 5 = 108 when rejected are new-only and prior_demoted=0",
            "computed_final": len(ready_before) + len(valid_new) - len(prior_demoted),
            "actual_final": len(ready_after),
            "alt_computed": len(ready_before) + len(gross_candidates) - len(rejected_new) - len(rejected_prior)
            if len(gross_candidates) == len(valid_new) + len(rejected_new) + len(rejected_prior)
            else None,
            "classification": (
                "A_new_batch_002_false_positives"
                if rejected_new and not rejected_prior and not prior_demoted
                else "B_or_mixed"
            ),
        },
        "demotion_details": demotions,
        "tier_ready_before": dict(Counter(
            (r.get("canonical_level") or "")
            for r in before_rows
            if (r.get("contact_readiness") or "") in READY
        )),
        "tier_ready_after": dict(Counter(
            (r.get("canonical_level") or "")
            for r in after_rows
            if (r.get("contact_readiness") or "") in READY
        )),
        "tier_active": dict(Counter((r.get("canonical_level") or "") for r in after_rows)),
        "tier_batch_ready_now": dict(Counter(
            (r.get("canonical_level") or "")
            for r in batch_rows
            if (r.get("contact_readiness") or "") in READY
        )),
        "tier_rejected_new": {},
    }

    # Map rejected to names/levels
    after_by_id = {(r.get("program_id") or ""): r for r in after_rows}
    before_by_id = {(r.get("program_id") or ""): r for r in before_rows}
    rejected_rows = []
    for d in demotions:
        pid = d.get("program_id") or ""
        rejected_rows.append({
            "program_id": pid,
            "name": d.get("name"),
            "before_scrub_readiness": d.get("before"),
            "after_scrub_readiness": d.get("after"),
            "baseline_readiness": (before_by_id.get(pid) or {}).get("contact_readiness"),
            "final_readiness": (after_by_id.get(pid) or {}).get("contact_readiness"),
            "in_baseline_ready_51": pid in ready_before,
            "in_final_ready": pid in ready_after,
            "questionnaire_cleared": not bool(d.get("questionnaire")),
            "staff_preserved": bool(d.get("staff")),
            "football_preserved": bool(d.get("football")),
            "athletics_preserved": bool(d.get("athletics")),
        })
    report["rejected_questionnaire_audit"] = rejected_rows
    report["tier_rejected_new"] = dict(Counter(
        (after_by_id.get(pid) or before_by_id.get(pid) or {}).get("canonical_level") or ""
        for pid in rejected_new
    ))

    # malformed URL remnant check
    malformed_left = []
    for r in after_rows:
        for field in (
            "recruiting_questionnaire_url",
            "football_staff_url",
            "football_program_url",
            "athletics_url",
            "camps_url",
        ):
            url = (r.get(field) or "")
            if re.search(r"\.(html?|php|aspx?)/[a-z0-9]", url, re.I) or (
                "/news-room/" in url.lower() and "/sports/" in url.lower()
            ):
                malformed_left.append({"program_id": r.get("program_id"), "field": field, "url": url[:120]})
    report["malformed_urls_remaining_in_registry"] = malformed_left

    # duplicates
    ids = [(r.get("program_id") or "") for r in after_rows]
    dupes = [pid for pid, n in Counter(ids).items() if n > 1 and pid]
    report["duplicate_active_ids"] = dupes

    out_path = OUT / "readiness_reconciliation.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report["sizes"], indent=2))
    print("classification", report["arithmetic_check"]["classification"])
    print("computed_final", report["arithmetic_check"]["computed_final"])
    print("prior_demoted", len(prior_demoted), sorted(prior_demoted)[:10])
    print("rejected_new", len(rejected_new))
    print("rejected_prior", len(rejected_prior))
    print("malformed_left", len(malformed_left))
    print("dupes", dupes)
    print("wrote", out_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
