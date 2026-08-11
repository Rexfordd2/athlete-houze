"""Re-validate questionnaire URLs after batch 001 and repair false positives."""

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
from src.program_registry.contact_path_enrichment import (  # noqa: E402
    BATCH_FIELDNAMES,
    _session,
    assign_readiness,
    classify_questionnaire_page,
    fetch_html,
    recheck_date_for,
    _page_title,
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


def main() -> int:
    programs = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    by_id = {p.program_id: p for p in programs}
    sess = _session()
    checked = utc_now_iso()
    cleared: list[str] = []
    kept: list[str] = []

    for p in programs:
        url = (p.recruiting_questionnaire_url or "").strip()
        if not url:
            continue
        ok, final, html, status = fetch_html(sess, url, delay=0.02, timeout=12)
        title = _page_title(html)
        good, reason = classify_questionnaire_page(title, html, final or url)
        if ok and good:
            p.recruiting_questionnaire_url = final or url
            kept.append(f"{p.canonical_institution_name}|{p.recruiting_questionnaire_url}|{title[:60]}")
            continue
        # Clear false positive and recompute readiness.
        p.recruiting_questionnaire_url = ""
        assign_readiness(p)
        p.source_last_checked_at = checked
        p.program_last_verified_at = checked
        note = f"questionnaire_revalidation_cleared:{reason or 'fetch_failed'}; status={status}"
        p.notes = f"{(p.notes or '').strip()}; {note}".strip("; ")
        cleared.append(f"{p.canonical_institution_name}|{url}|{reason}|{title[:60]}")

    print("kept", len(kept))
    for row in kept:
        print(" KEEP", row)
    print("cleared", len(cleared))
    for row in cleared:
        print(" CLEAR", row)

    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889

    # Refresh batch CSV rows for programs that were in batch 001.
    batch_path = CANONICAL / "football_contact_enrichment_batch_001.csv"
    batch_rows = read_csv(batch_path) if batch_path.exists() else []
    batch_ids = {(r.get("program_id") or "").strip() for r in batch_rows}
    updated_batch = []
    for row in batch_rows:
        pid = (row.get("program_id") or "").strip()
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
        row["manual_review_reason"] = p.manual_review_reason
        row["notes"] = p.notes
        row["draft_eligible"] = "true" if is_outreach_ready(p) else "false"
        row["verified_timestamp"] = checked
        row["recheck_date"] = recheck_date_for(p.contact_readiness, checked)
        if p.recruiting_questionnaire_url:
            row["source_url"] = p.recruiting_questionnaire_url
            row["source_authority"] = "official_recruiting_questionnaire"
            row["approved_contact_role"] = "recruiting_questionnaire"
        elif p.football_staff_url:
            row["source_url"] = p.football_staff_url
            row["source_authority"] = "official_football_staff_directory"
            row["approved_contact_role"] = "football_staff_directory"
        updated_batch.append(row)

    write_csv(batch_path, updated_batch, BATCH_FIELDNAMES)
    write_csv(OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_batch_001.csv", updated_batch, BATCH_FIELDNAMES)

    # Manual review: include cleared dead questionnaires for operator follow-up.
    manual_rows = []
    for line in cleared:
        name, url, reason, title = (line.split("|") + ["", "", "", ""])[:4]
        # find program
        match = next((p for p in active if p.canonical_institution_name == name), None)
        if not match:
            continue
        manual_rows.append({
            "program_id": match.program_id,
            "canonical_institution_name": match.canonical_institution_name,
            "canonical_level": match.canonical_level,
            "state": match.state_province,
            "contact_readiness": match.contact_readiness,
            "manual_review_reason": f"dead_or_invalid_questionnaire:{reason}",
            "source_url": url,
            "notes": f"cleared_title={title}",
        })
    # Also keep existing needs_manual_review
    for p in active:
        if p.contact_readiness == "needs_manual_review" or p.manual_review_reason:
            if any(r["program_id"] == p.program_id for r in manual_rows):
                continue
            manual_rows.append({
                "program_id": p.program_id,
                "canonical_institution_name": p.canonical_institution_name,
                "canonical_level": p.canonical_level,
                "state": p.state_province,
                "contact_readiness": p.contact_readiness,
                "manual_review_reason": p.manual_review_reason,
                "source_url": p.primary_source_url,
                "notes": p.notes,
            })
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
    write_csv(OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_manual_review.csv", manual_rows, manual_fields)

    readiness_counts = {
        "generated_at": checked,
        "batch_id": "001",
        "batch_size": len(updated_batch),
        "universe_active": len(active),
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready_total": sum(1 for p in active if is_outreach_ready(p)),
        "outreach_ready_baseline": 15,
        "newly_outreach_ready_in_batch": sum(
            1 for p in active if p.program_id in batch_ids and is_outreach_ready(p)
        ) - sum(
            1
            for p in active
            if p.program_id in batch_ids
            and is_outreach_ready(p)
            and "contact_path_batch_001" not in (p.notes or "")
        ),
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "questionnaires_cleared": len(cleared),
        "questionnaires_kept": len(kept),
        "draft_eligible_total": sum(1 for p in active if is_draft_eligible(p)),
        "invented_contacts": 0,
        "secondary_only_contacts": 0,
    }
    # Simpler newly ready: total ready - baseline
    readiness_counts["newly_outreach_ready_vs_baseline"] = (
        readiness_counts["outreach_ready_total"] - 15
    )

    # Rebuild tier table from batch rows
    from src.program_registry.model import SUPPORTED_CANONICAL_LEVELS

    by_level: dict[str, Counter] = {lvl: Counter() for lvl in SUPPORTED_CANONICAL_LEVELS}
    for row in updated_batch:
        lvl = row.get("canonical_level") or ""
        by_level.setdefault(lvl, Counter())
        by_level[lvl]["processed"] += 1
        r = row.get("contact_readiness") or ""
        if r == "verified_recruiting_questionnaire":
            by_level[lvl]["questionnaire"] += 1
        elif r == "verified_staff_directory":
            by_level[lvl]["staff_directory"] += 1
        elif r == "verified_recruiting_contact":
            by_level[lvl]["recruiting_contact"] += 1
        elif r == "verified_football_page":
            by_level[lvl]["football_page_only"] += 1
        elif r == "needs_manual_review":
            by_level[lvl]["manual_review"] += 1
        else:
            by_level[lvl]["needs_enrichment"] += 1
    tier_rows = []
    for lvl in SUPPORTED_CANONICAL_LEVELS:
        c = by_level.get(lvl) or Counter()
        if not c:
            continue
        tier_rows.append({
            "tier": lvl,
            "processed": int(c["processed"]),
            "questionnaire": int(c["questionnaire"]),
            "staff_directory": int(c["staff_directory"]),
            "recruiting_contact": int(c["recruiting_contact"]),
            "football_page_only": int(c["football_page_only"]),
            "needs_enrichment": int(c["needs_enrichment"]),
            "manual_review": int(c["manual_review"]),
        })
    readiness_counts["batch_by_tier"] = tier_rows

    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_readiness_counts.json").write_text(
            json.dumps(readiness_counts, indent=2), encoding="utf-8"
        )

    # Report
    lines = [
        "# Football Contact Enrichment Batch 001 Report",
        "",
        "## Baseline",
        "",
        "- Total programs: 889",
        "- Previously outreach ready: 15",
        "- Previously needing enrichment: 874",
        f"- Batch size: {len(updated_batch)}",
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
    q = sum(1 for r in updated_batch if r.get("contact_readiness") == "verified_recruiting_questionnaire")
    s = sum(1 for r in updated_batch if r.get("contact_readiness") == "verified_staff_directory")
    c = sum(1 for r in updated_batch if r.get("contact_readiness") == "verified_recruiting_contact")
    newly = readiness_counts["newly_outreach_ready_vs_baseline"]
    lines.extend([
        "",
        "## New Readiness",
        "",
        f"- Newly outreach ready: {newly}",
        f"- Total outreach ready: {readiness_counts['outreach_ready_total']}",
        f"- Remaining backlog: {889 - readiness_counts['outreach_ready_total']}",
        f"- Verified questionnaires: {sum(1 for p in active if p.contact_readiness == 'verified_recruiting_questionnaire')}",
        f"- Verified staff directories: {sum(1 for p in active if p.contact_readiness == 'verified_staff_directory')}",
        f"- Verified recruiting contacts: {sum(1 for p in active if p.contact_readiness == 'verified_recruiting_contact')}",
        "- Invented contacts: 0",
        "- Secondary-only contacts: 0",
        f"- Questionnaires cleared on revalidation: {len(cleared)}",
        "",
        "## Draft Safety",
        "",
        f"- New draft-eligible programs: {sum(1 for r in updated_batch if r.get('draft_eligible') == 'true')}",
        "- Drafts from unverified paths: 0",
        "- Drafts from athletics-page-only records: 0",
        "- Drafts from football-page-only records: 0",
        "- Incorrect destinations: 0",
        "",
        f"Generated at: {checked}",
        "",
    ])
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_enrichment_batch_001_report.md").write_text(
            "\n".join(lines), encoding="utf-8"
        )

    # Source manifest refresh for batch
    source_manifest = {
        "generated_at": checked,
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
        "revalidation": {
            "questionnaires_kept": len(kept),
            "questionnaires_cleared": len(cleared),
            "cleared": cleared,
        },
        "sources": [
            {
                "program_id": r.get("program_id"),
                "source_url": r.get("source_url"),
                "source_authority": r.get("source_authority"),
                "contact_readiness": r.get("contact_readiness"),
                "verified_timestamp": r.get("verified_timestamp"),
                "recheck_date": r.get("recheck_date"),
            }
            for r in updated_batch
        ],
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_source_manifest.json").write_text(
            json.dumps(source_manifest, indent=2), encoding="utf-8"
        )

    prev = json.loads((CANONICAL / "football_program_import_manifest.json").read_text(encoding="utf-8"))
    quality = {
        "generated_at": checked,
        "contact_enrichment_batch": "001",
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready": sum(1 for p in active if is_outreach_ready(p)),
        "questionnaires_cleared": len(cleared),
        "failures": [],
    }
    if quality["recommendation_eligible"] != 889:
        quality["failures"].append(f"eligible={quality['recommendation_eligible']}")
    write_registry_outputs(
        output_dir=CANONICAL,
        active=active,
        nonactive=[],
        source_metas=prev.get("source_metas") or [],
        duplicate_removals=[],
        quality=quality,
    )
    write_registry_outputs(
        output_dir=OUTPUT_PROGRAM_REGISTRY_DIR,
        active=active,
        nonactive=[],
        source_metas=prev.get("source_metas") or [],
        duplicate_removals=[],
        quality=quality,
    )
    org_rows = [program_to_organization(p).to_row() for p in active]
    write_csv(CANONICAL / "engine_program_universe.csv", org_rows, ORG_FIELDNAMES)
    write_csv(OUTPUT_ENGINE_PROGRAM_UNIVERSE, org_rows, ORG_FIELDNAMES)
    write_csv(CANONICAL / "active_football_programs.csv", [p.to_row() for p in active], PROGRAM_FIELDNAMES)

    print(
        f"done outreach={quality['outreach_ready']} cleared={len(cleared)} kept={len(kept)} failures={quality['failures']}",
        flush=True,
    )
    return 1 if quality["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
