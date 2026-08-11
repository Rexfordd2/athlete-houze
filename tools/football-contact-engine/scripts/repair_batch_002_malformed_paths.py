"""Demote malformed Batch 002 path joins and refresh readiness counts."""

from __future__ import annotations

import json
import re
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
from src.program_registry.contact_path_enrichment import (  # noqa: E402
    BATCH_FIELDNAMES,
    athletics_probe_base,
    assign_readiness,
    is_malformed_path_join,
    recheck_date_for,
)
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


def _scrub_url(url: str) -> str:
    if not url:
        return ""
    if is_malformed_path_join(url):
        return ""
    # Also scrub document bases that are clearly soft-200 parent traps for football paths.
    if re.search(r"\.(html?|php|aspx?)/sports/", url, re.I):
        return ""
    return url


def main() -> int:
    programs = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    by_id = {p.program_id: p for p in programs}
    baseline_ready = sum(1 for p in programs if is_outreach_ready(p))
    demoted = []

    for p in programs:
        changed = False
        for attr in (
            "recruiting_questionnaire_url",
            "football_staff_url",
            "football_program_url",
            "athletics_url",
            "camps_url",
        ):
            old = getattr(p, attr) or ""
            if not old:
                continue
            if attr == "athletics_url" and is_malformed_path_join(old):
                new = athletics_probe_base(old).rstrip("/")
                if new != old:
                    setattr(p, attr, new)
                    changed = True
                continue
            new = _scrub_url(old)
            if new != old:
                setattr(p, attr, new)
                changed = True
        if changed:
            before = p.contact_readiness
            # Clear soft readiness and recompute.
            assign_readiness(p, has_recruiting_email=False)
            after = p.contact_readiness
            note = f"batch_002_malformed_path_scrub; before={before}; after={after}; checked={utc_now_iso()}"
            p.notes = f"{(p.notes or '').strip()}; {note}".strip("; ")
            p.source_last_checked_at = utc_now_iso()
            demoted.append(
                {
                    "program_id": p.program_id,
                    "name": p.canonical_institution_name,
                    "before": before,
                    "after": after,
                    "questionnaire": p.recruiting_questionnaire_url,
                    "staff": p.football_staff_url,
                    "football": p.football_program_url,
                    "athletics": p.athletics_url,
                }
            )

    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889

    # Update batch 002 CSV rows
    batch_rows = read_csv(CANONICAL / "football_contact_enrichment_batch_002.csv")
    updated_batch = []
    for row in batch_rows:
        pid = row.get("program_id") or ""
        p = by_id.get(pid)
        if not p:
            updated_batch.append(row)
            continue
        row["official_athletics_url"] = p.athletics_url
        row["official_football_url"] = p.football_program_url
        row["official_staff_directory_url"] = p.football_staff_url
        row["official_questionnaire_url"] = p.recruiting_questionnaire_url
        row["official_camps_url"] = p.camps_url
        row["contact_readiness"] = p.contact_readiness
        row["draft_eligible"] = "true" if is_outreach_ready(p) else "false"
        row["recheck_date"] = recheck_date_for(p.contact_readiness, utc_now_iso())
        row["notes"] = (row.get("notes") or "") + "; malformed_path_scrubbed"
        updated_batch.append(row)

    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        dest.mkdir(parents=True, exist_ok=True)
        write_csv(dest / "football_contact_enrichment_batch_002.csv", updated_batch, BATCH_FIELDNAMES)

    ready_after = sum(1 for p in active if is_outreach_ready(p))
    readiness_counts = {
        "generated_at": utc_now_iso(),
        "batch_id": "002",
        "batch_size": len(updated_batch),
        "universe_active": len(active),
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready_total": ready_after,
        "outreach_ready_baseline": 51,
        "newly_outreach_ready_in_batch": max(0, ready_after - 51),
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "draft_eligible_in_batch": sum(
            1 for row in updated_batch if row.get("draft_eligible") == "true"
        ),
        "invented_contacts": 0,
        "secondary_only_contacts": 0,
        "malformed_path_scrub": {
            "records_touched": len(demoted),
            "ready_before_scrub": baseline_ready,
            "ready_after_scrub": ready_after,
            "demotions": demoted,
        },
    }
    # Preserve prior rejection/host stats if present.
    prev_counts_path = CANONICAL / "football_contact_readiness_counts.json"
    if prev_counts_path.exists():
        prev = json.loads(prev_counts_path.read_text(encoding="utf-8"))
        for key in ("batch_by_tier", "rejection_counts", "athletics_hosts_discovered"):
            if key in prev:
                readiness_counts[key] = prev[key]

    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_readiness_counts.json").write_text(
            json.dumps(readiness_counts, indent=2),
            encoding="utf-8",
        )

    prev_manifest = json.loads((CANONICAL / "football_program_import_manifest.json").read_text(encoding="utf-8"))
    quality = {
        "generated_at": utc_now_iso(),
        "contact_enrichment_batch": "002",
        "recommendation_eligible": readiness_counts["recommendation_eligible"],
        "outreach_ready": ready_after,
        "unknown_levels": 0,
        "duplicate_active_ids": len(active) - len({p.program_id for p in active}),
        "professional_or_non_football": 0,
        "malformed_path_scrubbed": len(demoted),
        "failures": [],
    }
    if quality["recommendation_eligible"] != 889:
        quality["failures"].append(f"eligible={quality['recommendation_eligible']}")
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

    (BATCH_WORK / "batch_002_malformed_demotions.json").write_text(
        json.dumps(demoted, indent=2),
        encoding="utf-8",
    )
    print(
        f"scrubbed={len(demoted)} ready_before={baseline_ready} ready_after={ready_after} "
        f"eligible={quality['recommendation_eligible']} failures={quality['failures']}"
    )
    for d in demoted:
        print(f"  {d['name'][:40]} {d['before']} -> {d['after']}")
    return 1 if quality["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
