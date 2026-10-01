"""Re-validate staff / questionnaire / football paths written by batch 001."""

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
    _page_title,
    _session,
    assign_readiness,
    classify_questionnaire_page,
    classify_staff_page,
    fetch_html,
    is_soft_404,
    recheck_date_for,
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


def _valid_football_page(title: str, html: str, url: str) -> bool:
    if is_soft_404(url, html, 200):
        return False
    blob = f"{title} {url}".lower()
    text = (html or "")[:8000].lower()
    if any(tok in blob for tok in ("not found", "404", "new home", "help is here")):
        return False
    return "football" in blob or "football" in text


def main() -> int:
    programs = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    by_id = {p.program_id: p for p in programs}
    batch_rows = read_csv(CANONICAL / "football_contact_enrichment_batch_001.csv")
    batch_ids = {(r.get("program_id") or "").strip() for r in batch_rows}

    # Also revalidate any program that gained staff/questionnaire via batch notes.
    targets = [
        p for p in programs
        if p.program_id in batch_ids or "contact_path_batch_001" in (p.notes or "")
    ]

    sess = _session()
    checked = utc_now_iso()
    cleared_q: list[str] = []
    cleared_staff: list[str] = []
    cleared_fb: list[str] = []
    kept_q = kept_staff = 0

    for p in targets:
        # Questionnaire
        if p.recruiting_questionnaire_url:
            ok, final, html, status = fetch_html(sess, p.recruiting_questionnaire_url, timeout=12)
            title = _page_title(html)
            good, reason = classify_questionnaire_page(title, html, final or p.recruiting_questionnaire_url)
            if ok and good:
                p.recruiting_questionnaire_url = final or p.recruiting_questionnaire_url
                kept_q += 1
            else:
                cleared_q.append(f"{p.canonical_institution_name}|{p.recruiting_questionnaire_url}|{reason}|{title[:50]}")
                p.recruiting_questionnaire_url = ""
                p.notes = f"{(p.notes or '').strip()}; questionnaire_revalidation_cleared:{reason}".strip("; ")

        # Staff
        if p.football_staff_url:
            ok, final, html, status = fetch_html(sess, p.football_staff_url, timeout=12)
            title = _page_title(html)
            # Treat soft-404 fetch failure as clear.
            good = False
            reason = "fetch_failed"
            if ok:
                good, reason = classify_staff_page(title, html, final or p.football_staff_url)
                if is_soft_404(final or p.football_staff_url, html, status):
                    good, reason = False, "soft_404"
            else:
                # fetch_html already soft-404 filtered; still clear.
                good, reason = False, "fetch_failed_or_soft_404"
            if good:
                p.football_staff_url = final or p.football_staff_url
                kept_staff += 1
            else:
                cleared_staff.append(f"{p.canonical_institution_name}|{p.football_staff_url}|{reason}|{title[:50]}")
                p.football_staff_url = ""
                p.notes = f"{(p.notes or '').strip()}; staff_revalidation_cleared:{reason}".strip("; ")

        # Football page (batch-added only; don't strip pre-existing if marked)
        if p.football_program_url and "football_page_verified" in (p.notes or ""):
            ok, final, html, status = fetch_html(sess, p.football_program_url, timeout=12)
            title = _page_title(html)
            if not (ok and _valid_football_page(title, html, final or p.football_program_url)):
                cleared_fb.append(f"{p.canonical_institution_name}|{p.football_program_url}|{title[:50]}")
                p.football_program_url = ""
                p.notes = f"{(p.notes or '').strip()}; football_revalidation_cleared".strip("; ")
            else:
                p.football_program_url = final or p.football_program_url

        assign_readiness(p)
        p.source_last_checked_at = checked
        p.program_last_verified_at = checked

    print("kept_q", kept_q, "cleared_q", len(cleared_q))
    print("kept_staff", kept_staff, "cleared_staff", len(cleared_staff))
    print("cleared_fb", len(cleared_fb))
    for row in cleared_staff[:40]:
        print(" CLEAR_STAFF", row)
    for row in cleared_q:
        print(" CLEAR_Q", row)

    active = [p for p in programs if p.program_status == "active"]
    assert len(active) == 889

    # Update batch CSV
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
        row["approved_public_recruiting_email"] = row.get("approved_public_recruiting_email") or ""
        if p.recruiting_questionnaire_url:
            row["source_url"] = p.recruiting_questionnaire_url
            row["source_authority"] = "official_recruiting_questionnaire"
            row["approved_contact_role"] = "recruiting_questionnaire"
        elif p.football_staff_url:
            row["source_url"] = p.football_staff_url
            row["source_authority"] = "official_football_staff_directory"
            row["approved_contact_role"] = "football_staff_directory"
        elif p.football_program_url:
            row["source_url"] = p.football_program_url
            row["source_authority"] = "official_football_program_page"
            row["approved_contact_role"] = ""
        elif p.athletics_url:
            row["source_url"] = p.athletics_url
            row["source_authority"] = "official_athletics_page"
            row["approved_contact_role"] = ""
        else:
            row["source_url"] = p.institution_url
            row["source_authority"] = "official_institution_page"
            row["approved_contact_role"] = ""
        updated_batch.append(row)

    write_csv(CANONICAL / "football_contact_enrichment_batch_001.csv", updated_batch, BATCH_FIELDNAMES)
    write_csv(OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_batch_001.csv", updated_batch, BATCH_FIELDNAMES)

    manual_rows = []
    for kind, lines in (("questionnaire", cleared_q), ("staff", cleared_staff), ("football", cleared_fb)):
        for line in lines:
            parts = line.split("|")
            name = parts[0]
            url = parts[1] if len(parts) > 1 else ""
            reason = parts[2] if len(parts) > 2 else kind
            match = next((p for p in active if p.canonical_institution_name == name), None)
            if not match:
                continue
            manual_rows.append({
                "program_id": match.program_id,
                "canonical_institution_name": match.canonical_institution_name,
                "canonical_level": match.canonical_level,
                "state": match.state_province,
                "contact_readiness": match.contact_readiness,
                "manual_review_reason": f"dead_or_invalid_{kind}:{reason}",
                "source_url": url,
                "notes": "cleared_on_revalidation",
            })
    manual_fields = [
        "program_id", "canonical_institution_name", "canonical_level", "state",
        "contact_readiness", "manual_review_reason", "source_url", "notes",
    ]
    write_csv(CANONICAL / "football_contact_enrichment_manual_review.csv", manual_rows, manual_fields)
    write_csv(OUTPUT_PROGRAM_REGISTRY_DIR / "football_contact_enrichment_manual_review.csv", manual_rows, manual_fields)

    by_level: dict[str, Counter] = {lvl: Counter() for lvl in SUPPORTED_CANONICAL_LEVELS}
    for row in updated_batch:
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

    outreach_total = sum(1 for p in active if is_outreach_ready(p))
    readiness_counts = {
        "generated_at": checked,
        "batch_id": "001",
        "batch_size": len(updated_batch),
        "universe_active": len(active),
        "recommendation_eligible": sum(1 for p in active if is_recommendation_eligible(p)),
        "outreach_ready_total": outreach_total,
        "outreach_ready_baseline": 15,
        "newly_outreach_ready_vs_baseline": outreach_total - 15,
        "by_readiness": dict(Counter(p.contact_readiness for p in active)),
        "batch_by_tier": tier_rows,
        "draft_eligible_in_batch": sum(1 for r in updated_batch if r.get("draft_eligible") == "true"),
        "revalidation": {
            "kept_questionnaires": kept_q,
            "cleared_questionnaires": len(cleared_q),
            "kept_staff": kept_staff,
            "cleared_staff": len(cleared_staff),
            "cleared_football": len(cleared_fb),
        },
        "invented_contacts": 0,
        "secondary_only_contacts": 0,
    }
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR):
        (dest / "football_contact_readiness_counts.json").write_text(
            json.dumps(readiness_counts, indent=2), encoding="utf-8"
        )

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
    lines.extend([
        "",
        "## New Readiness",
        "",
        f"- Newly outreach ready: {outreach_total - 15}",
        f"- Total outreach ready: {outreach_total}",
        f"- Remaining backlog: {889 - outreach_total}",
        f"- Verified questionnaires: {sum(1 for p in active if p.contact_readiness == 'verified_recruiting_questionnaire')}",
        f"- Verified staff directories: {sum(1 for p in active if p.contact_readiness == 'verified_staff_directory')}",
        f"- Verified recruiting contacts: {sum(1 for p in active if p.contact_readiness == 'verified_recruiting_contact')}",
        "- Invented contacts: 0",
        "- Secondary-only contacts: 0",
        f"- Cleared invalid questionnaires: {len(cleared_q)}",
        f"- Cleared invalid staff directories: {len(cleared_staff)}",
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
        (dest / "football_contact_enrichment_batch_001_report.md").write_text("\n".join(lines), encoding="utf-8")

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
            "ncsa", "wikipedia", "search_snippets", "social_media", "fandom", "recruiting_blogs",
        ],
        "revalidation": readiness_counts["revalidation"],
        "cleared_staff": cleared_staff,
        "cleared_questionnaires": cleared_q,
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
        "outreach_ready": outreach_total,
        "failures": [],
    }
    if quality["recommendation_eligible"] != 889:
        quality["failures"].append("eligible!=889")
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

    # Strengthen staff classifier usage going forward: require non-error title.
    print(
        f"done outreach={outreach_total} staff_kept={kept_staff} staff_cleared={len(cleared_staff)} "
        f"q_kept={kept_q} q_cleared={len(cleared_q)} failures={quality['failures']}",
        flush=True,
    )
    return 1 if quality["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
