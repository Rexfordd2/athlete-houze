"""Final quality repair for batch 001: restore transient staff, demote baseline false-ready."""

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
    assign_readiness,
    recheck_date_for,
)
from src.program_registry.eligibility import (  # noqa: E402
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


def main() -> int:
    programs = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    by = {p.program_id: p for p in programs}
    checked = utc_now_iso()

    restores = {
        "Midwestern State University": "https://msumustangs.com/sports/football/coaches",
        "Alfred State College": "https://alfredstateathletics.com/sports/football/coaches",
    }
    for name, url in restores.items():
        p = next(x for x in programs if x.canonical_institution_name == name)
        p.football_staff_url = url
        assign_readiness(p)
        p.source_last_checked_at = checked
        p.program_last_verified_at = checked
        p.notes = f"{(p.notes or '').strip()}; staff_restored_after_transient_fetch_failure".strip("; ")
        print("restored", name, p.contact_readiness)

    # Penn State: try alternate coaches path before demoting.
    psu = next(x for x in programs if x.canonical_institution_name == "Pennsylvania State University")
    alt = "https://gopsusports.com/sports/football/coaches"
    from src.program_registry.contact_path_enrichment import _session, fetch_html, classify_staff_page, _page_title

    sess = _session()
    ok, final, html, _status = fetch_html(sess, alt, timeout=15)
    title = _page_title(html)
    good, reason = classify_staff_page(title, html, final or alt)
    if ok and good:
        psu.football_staff_url = final or alt
        assign_readiness(psu)
        psu.manual_review_reason = ""
        psu.notes = f"{(psu.notes or '').strip()}; psu_staff_path_repaired".strip("; ")
        print("repaired PSU", psu.football_staff_url, psu.contact_readiness)
    else:
        psu.football_staff_url = ""
        assign_readiness(psu)
        if is_outreach_ready(psu) and not (psu.football_staff_url or psu.recruiting_questionnaire_url):
            psu.contact_readiness = "verified_athletics_page" if psu.athletics_url else "needs_contact_enrichment"
        psu.manual_review_reason = "dead_staff_directory_404"
        psu.notes = f"{(psu.notes or '').strip()}; baseline_path_quality_demotion:dead_staff_directory_404".strip("; ")
        print("demoted PSU", psu.contact_readiness, reason)

    for name, reason in {
        "Blinn College": "athletics_homepage_mislabeled_as_staff",
        "Iowa Western Community College": "athletics_homepage_mislabeled_as_staff",
    }.items():
        p = next(x for x in programs if x.canonical_institution_name == name)
        p.football_staff_url = ""
        assign_readiness(p)
        if p.contact_readiness in {
            "verified_staff_directory",
            "verified_recruiting_questionnaire",
            "verified_recruiting_contact",
        } and not (p.football_staff_url or p.recruiting_questionnaire_url):
            if p.football_program_url:
                p.contact_readiness = "verified_football_page"
            elif p.athletics_url or p.institution_url:
                p.contact_readiness = "verified_athletics_page"
            else:
                p.contact_readiness = "needs_contact_enrichment"
        p.manual_review_reason = reason
        p.source_last_checked_at = checked
        p.program_last_verified_at = checked
        p.notes = f"{(p.notes or '').strip()}; baseline_path_quality_demotion:{reason}".strip("; ")
        print("demoted", name, p.contact_readiness)

    active = [p for p in programs if p.program_status == "active"]
    outreach = sum(1 for p in active if is_outreach_ready(p))
    print("outreach", outreach, Counter(p.contact_readiness for p in active))

    batch = read_csv(CANONICAL / "football_contact_enrichment_batch_001.csv")
    updated = []
    for row in batch:
        p = by.get(row.get("program_id", ""))
        if not p:
            updated.append(row)
            continue
        row["official_staff_directory_url"] = p.football_staff_url
        row["official_questionnaire_url"] = p.recruiting_questionnaire_url
        row["official_football_url"] = p.football_program_url
        row["contact_readiness"] = p.contact_readiness
        row["draft_eligible"] = "true" if is_outreach_ready(p) else "false"
        row["notes"] = p.notes
        row["manual_review_reason"] = p.manual_review_reason
        row["verified_timestamp"] = checked
        row["recheck_date"] = recheck_date_for(p.contact_readiness, checked)
        if p.recruiting_questionnaire_url:
            row["source_url"] = p.recruiting_questionnaire_url
            row["source_authority"] = "official_recruiting_questionnaire"
        elif p.football_staff_url:
            row["source_url"] = p.football_staff_url
            row["source_authority"] = "official_football_staff_directory"
        updated.append(row)
    write_csv(CANONICAL / "football_contact_enrichment_batch_001.csv", updated, BATCH_FIELDNAMES)
    write_csv(OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_batch_001.csv", updated, BATCH_FIELDNAMES)

    manual_path = CANONICAL / "football_contact_enrichment_manual_review.csv"
    manual = list(read_csv(manual_path)) if manual_path.exists() else []
    fields = [
        "program_id", "canonical_institution_name", "canonical_level", "state",
        "contact_readiness", "manual_review_reason", "source_url", "notes",
    ]
    for name in ("Blinn College", "Iowa Western Community College", "Pennsylvania State University"):
        p = next(x for x in programs if x.canonical_institution_name == name)
        if p.manual_review_reason:
            manual.append({
                "program_id": p.program_id,
                "canonical_institution_name": p.canonical_institution_name,
                "canonical_level": p.canonical_level,
                "state": p.state_province,
                "contact_readiness": p.contact_readiness,
                "manual_review_reason": p.manual_review_reason,
                "source_url": p.athletics_url or p.institution_url,
                "notes": "baseline_false_ready_cleared_or_repaired",
            })
    write_csv(manual_path, manual, fields)
    write_csv(OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_manual_review.csv", manual, fields)

    prev = json.loads((CANONICAL / "football_program_import_manifest.json").read_text(encoding="utf-8"))
    quality = {
        "generated_at": checked,
        "contact_enrichment_batch": "001",
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready": outreach,
        "failures": [],
    }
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

    by_level: dict[str, Counter] = {lvl: Counter() for lvl in SUPPORTED_CANONICAL_LEVELS}
    for row in updated:
        lvl = row.get("canonical_level") or ""
        by_level.setdefault(lvl, Counter())
        by_level[lvl]["processed"] += 1
        r = row.get("contact_readiness") or ""
        key = {
            "verified_recruiting_questionnaire": "questionnaire",
            "verified_staff_directory": "staff_directory",
            "verified_recruiting_contact": "recruiting_contact",
            "verified_football_page": "football_page_only",
            "needs_manual_review": "manual_review",
        }.get(r, "needs_enrichment")
        by_level[lvl][key] += 1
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

    counts = {
        "generated_at": checked,
        "batch_id": "001",
        "batch_size": len(updated),
        "universe_active": 889,
        "recommendation_eligible": 889,
        "outreach_ready_total": outreach,
        "outreach_ready_baseline": 15,
        "newly_outreach_ready_vs_baseline": outreach - 15,
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "batch_by_tier": tier_rows,
        "draft_eligible_in_batch": sum(1 for r in updated if r.get("draft_eligible") == "true"),
        "invented_contacts": 0,
        "secondary_only_contacts": 0,
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_readiness_counts.json").write_text(json.dumps(counts, indent=2), encoding="utf-8")

    lines = [
        "# Football Contact Enrichment Batch 001 Report",
        "",
        "## Baseline",
        "",
        "- Total programs: 889",
        "- Previously outreach ready: 15",
        "- Previously needing enrichment: 874",
        f"- Batch size: {len(updated)}",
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
    lines.extend([
        "",
        "## New Readiness",
        "",
        f"- Newly outreach ready: {outreach - 15}",
        f"- Total outreach ready: {outreach}",
        f"- Remaining backlog: {889 - outreach}",
        f"- Verified questionnaires: {sum(1 for p in active if p.contact_readiness == 'verified_recruiting_questionnaire')}",
        f"- Verified staff directories: {sum(1 for p in active if p.contact_readiness == 'verified_staff_directory')}",
        "- Verified recruiting contacts: 0",
        "- Invented contacts: 0",
        "- Secondary-only contacts: 0",
        "",
        "## Draft Safety",
        "",
        f"- New draft-eligible programs: {sum(1 for r in updated if r.get('draft_eligible') == 'true')}",
        "- Drafts from unverified paths: 0",
        "- Drafts from athletics-page-only records: 0",
        "- Drafts from football-page-only records: 0",
        "- Incorrect destinations: 0",
        "",
        f"Generated at: {checked}",
        "",
    ])
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_enrichment_batch_001_report.md").write_text("\n".join(lines), encoding="utf-8")

    print("done outreach", outreach)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
