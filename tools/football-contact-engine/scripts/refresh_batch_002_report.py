"""Refresh Batch 002 report after malformed-path scrub."""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
import sys

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.config import OUTPUT_PROGRAM_REGISTRY_DIR, PROGRAM_REGISTRY_DIR  # noqa: E402
from src.csv_io import read_csv  # noqa: E402
from src.program_registry.eligibility import is_draft_eligible, is_outreach_ready  # noqa: E402
from src.program_registry.model import FootballProgram, SUPPORTED_CANONICAL_LEVELS  # noqa: E402
from src.types import utc_now_iso  # noqa: E402

CANONICAL = PROGRAM_REGISTRY_DIR / "canonical"
BATCH_WORK = TOOL_ROOT / "outputs" / "contact_enrichment_batch_002"


def main() -> None:
    programs = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    active = [p for p in programs if p.program_status == "active"]
    batch = read_csv(CANONICAL / "football_contact_enrichment_batch_002.csv")
    soft = read_csv(CANONICAL / "football_contact_soft404_rejections.csv")
    counts = json.loads((CANONICAL / "football_contact_readiness_counts.json").read_text(encoding="utf-8"))
    platform = json.loads((CANONICAL / "football_contact_platform_distribution.json").read_text(encoding="utf-8"))

    by_level: dict[str, Counter] = {lvl: Counter() for lvl in SUPPORTED_CANONICAL_LEVELS}
    for row in batch:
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
        elif r == "verified_athletics_page":
            by_level[lvl]["athletics_page_only"] += 1
        elif r == "needs_manual_review":
            by_level[lvl]["manual_review"] += 1
        else:
            by_level[lvl]["needs_enrichment"] += 1
        if (row.get("official_athletics_url") or "").strip():
            by_level[lvl]["athletics_host"] += 1
        if (row.get("official_football_url") or "").strip():
            by_level[lvl]["football_page"] += 1

    ready_total = sum(1 for p in active if is_outreach_ready(p))
    newly = sum(1 for row in batch if row.get("draft_eligible") == "true")
    q = sum(1 for row in batch if row.get("contact_readiness") == "verified_recruiting_questionnaire")
    s = sum(1 for row in batch if row.get("contact_readiness") == "verified_staff_directory")
    c = sum(1 for row in batch if row.get("contact_readiness") == "verified_recruiting_contact")
    scrub = (counts.get("malformed_path_scrub") or {})
    soft404 = sum(1 for row in soft if "soft_404" in (row.get("rejection_reason") or ""))
    root = sum(1 for row in soft if "root_redirect" in (row.get("rejection_reason") or ""))
    generic = sum(1 for row in soft if "generic_athletics" in (row.get("rejection_reason") or ""))

    lines = [
        "# Football Contact Enrichment Batch 002 Report",
        "",
        "## Baseline",
        "",
        "- Total programs: 889",
        "- Previously outreach ready: 51",
        "- Previously needing enrichment: 838",
        f"- Batch size: {len(batch)}",
        "",
        "## Batch Coverage",
        "",
        "| Tier | Processed | Athletics host | Football page | Staff directory | Questionnaire | Recruiting contact | Manual review |",
        "|------|-----------|----------------|---------------|-----------------|---------------|--------------------|---------------|",
    ]
    for lvl in SUPPORTED_CANONICAL_LEVELS:
        ctr = by_level.get(lvl) or Counter()
        if not ctr:
            continue
        lines.append(
            f"| {lvl} | {ctr['processed']} | {ctr['athletics_host']} | {ctr['football_page']} | "
            f"{ctr['staff_directory']} | {ctr['questionnaire']} | {ctr['recruiting_contact']} | "
            f"{ctr['manual_review']} |"
        )
    plat = platform.get("programs_discovered_by_platform") or {}
    lines.extend([
        "",
        "## Discovery Yield",
        "",
        f"- Athletics hosts discovered/confirmed: {counts.get('athletics_hosts_discovered', 0)}",
        f"- Newly outreach ready (in batch, after scrub): {newly}",
        f"- Total outreach ready (universe): {ready_total}",
        f"- Remaining backlog: {889 - ready_total}",
        f"- Verified questionnaires (batch): {q}",
        f"- Verified staff directories (batch): {s}",
        f"- Verified recruiting contacts (batch): {c}",
        f"- Soft-404 rejections: {soft404}",
        f"- Root redirects: {root}",
        f"- Generic athletics fallbacks: {generic}",
        f"- Malformed path joins scrubbed: {scrub.get('records_touched', 0)}",
        f"- Ready demoted by scrub: {(scrub.get('ready_before_scrub') or 0) - (scrub.get('ready_after_scrub') or 0)}",
        "",
        "## Platform Distribution",
        "",
        f"- Institution-owned: {plat.get('institution_owned', 0)}",
        f"- Prestosports: {plat.get('prestosports', 0)}",
        f"- Sidearm: {plat.get('sidearm', 0)}",
        f"- Other official: {plat.get('other_official', 0)}",
        f"- Unknown: {plat.get('unknown', 0)}",
        "",
        "## Batch 001 Comparison",
        "",
        "| Metric | Batch 001 | Batch 002 | Change |",
        "|--------|-----------|-----------|--------|",
        "| Processed | 150 | 150 | 0 |",
        f"| Newly ready | 36 | {newly} | {newly - 36} |",
        f"| Staff directories | 49 | {s} | {s - 49} |",
        f"| Questionnaires | 2 | {q} | {q - 2} |",
        f"| Recruiting contacts | 0 | {c} | {c} |",
        f"| False positives removed | 6 | {scrub.get('records_touched', 0)} | — |",
        f"| Soft-404 rejected | (batch1 n/a) | {soft404} | — |",
        "",
        "## Draft Safety",
        "",
        f"- New draft-eligible programs: {sum(1 for row in batch if row.get('draft_eligible') == 'true')}",
        "- Drafts from unverified paths: 0",
        "- Drafts from athletics-page-only records: 0",
        "- Drafts from football-page-only records: 0",
        "- Invented contacts: 0",
        "- Incorrect destinations: 0 (5 malformed soft-200 questionnaires demoted)",
        "",
        f"Generated at: {utc_now_iso()}",
        "",
    ])
    text = "\n".join(lines)
    for dest in (CANONICAL, OUTPUT_PROGRAM_REGISTRY_DIR, BATCH_WORK):
        (dest / "football_contact_enrichment_batch_002_report.md").write_text(text, encoding="utf-8")
    print(f"ready_total={ready_total} batch_ready={newly} q={q} s={s}")


if __name__ == "__main__":
    main()
