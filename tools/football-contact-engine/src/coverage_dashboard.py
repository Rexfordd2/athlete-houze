"""Contact coverage dashboard report."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from .config import (
    OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS,
    OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_COVERAGE_DASHBOARD,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_LAKE_DEDUPED,
    OUTPUT_CONTACT_LAKE_QUALITY_REPORT,
    OUTPUT_FINAL_MANUAL_REVIEW_SUMMARY,
    OUTPUT_UNRESOLVED_ORGANIZATIONS,
    OUTPUT_WEEKLY_PACKAGE_DIR,
    ensure_dirs,
)
from .csv_io import read_csv


def write_contact_coverage_dashboard(*, starting_contacts: Optional[int] = None) -> dict[str, int]:
    """Write contact coverage dashboard markdown report."""
    ensure_dirs()

    orgs = read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)
    contacts = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    deduped = read_csv(OUTPUT_CONTACT_LAKE_DEDUPED) if OUTPUT_CONTACT_LAKE_DEDUPED.exists() else contacts
    athlete_ready = read_csv(OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS)
    best_paths = read_csv(OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS)
    unresolved = read_csv(OUTPUT_UNRESOLVED_ORGANIZATIONS)
    manual_review = read_csv(OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS)

    org_ids_with_contact = {c.get("organization_id") for c in contacts if c.get("organization_id")}
    org_ids_athlete_ready = {c.get("organization_id") for c in athlete_ready if c.get("organization_id")}
    org_ids_fallback = {
        c.get("organization_id") for c in contacts
        if c.get("verification_status") == "fallback_only" and c.get("organization_id")
    }
    org_ids_unresolved = {r.get("organization_id") for r in unresolved if r.get("organization_id")}

    org_ids_with_path = {
        r.get("organization_id") for r in best_paths
        if r.get("best_contact_url") and r.get("verification_status") not in ("stale", "do_not_use", "manual_review")
    }

    levels = Counter(o.get("opportunity_level", "") for o in orgs)
    football_types = Counter(o.get("football_type", "") for o in orgs)
    source_types = Counter(c.get("contact_path_type", "") for c in contacts)
    source_domains = Counter(c.get("source_domain", "") for c in contacts if c.get("source_domain"))
    states = Counter(c.get("state_province", "") for c in contacts if c.get("state_province"))
    countries = Counter(c.get("country", "") for c in contacts if c.get("country"))

    failure_reasons = Counter(r.get("failure_reason", "") for r in unresolved)
    manual_org_ids = {r.get("organization_id") for r in manual_review if r.get("organization_id")}
    stale_count = sum(1 for c in contacts if c.get("verification_status") == "stale")
    fallback_count = sum(1 for c in contacts if c.get("verification_status") == "fallback_only")

    next_validation = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")
    start_contacts = starting_contacts if starting_contacts is not None else len(contacts)

    level_priority = {"NFL": 1, "college_fbs": 2, "college_fcs": 3, "CFL": 4, "UFL": 5}
    top_review = sorted(
        unresolved,
        key=lambda r: level_priority.get(r.get("opportunity_level", ""), 99),
    )[:50]

    lines = [
        "# Contact Coverage Dashboard",
        "",
        f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}",
        "",
        "## RC-7B Summary",
        "",
        f"- Starting contact lake rows: **{start_contacts}**",
        f"- Ending contact lake rows: **{len(contacts)}**",
        f"- Deduped contact rows: **{len(deduped)}**",
        f"- Organizations discovered: **{len(orgs)}**",
        f"- Organizations with at least one contact path: **{len(org_ids_with_contact)}**",
        f"- Athlete-ready contacts: **{len(athlete_ready)}**",
        f"- Fallback-only contacts: **{fallback_count}**",
        f"- Stale contacts: **{stale_count}**",
        f"- Unresolved organizations: **{len(org_ids_unresolved) or len(orgs) - len(org_ids_with_contact)}**",
        f"- Manual review remaining (unique orgs): **{len(manual_org_ids)}**",
        f"- Manual review target rows: **{len(manual_review)}**",
        f"- Weekly package: `{OUTPUT_WEEKLY_PACKAGE_DIR.name}/`",
        "",
        "## Organizations with athlete-ready contact",
        "",
        f"- **{len(org_ids_athlete_ready)}** organizations",
        f"- Organizations with only fallback contact: **{len(org_ids_fallback - org_ids_athlete_ready)}**",
        f"- Organizations with best contact path: **{len(org_ids_with_path)}**",
        "",
        "## Contacts by opportunity level",
        "",
    ]
    contact_levels = Counter(c.get("opportunity_level", "") for c in contacts)
    for level, count in sorted(contact_levels.items(), key=lambda x: -x[1]):
        lines.append(f"- {level}: **{count}**")

    lines.extend(["", "## Contacts by football type", ""])
    contact_ftypes = Counter(c.get("football_type", "") for c in contacts)
    for ftype, count in sorted(contact_ftypes.items(), key=lambda x: -x[1]):
        lines.append(f"- {ftype}: **{count}**")

    lines.extend(["", "## Contacts by state/province (top 15)", ""])
    for state, count in states.most_common(15):
        lines.append(f"- {state}: **{count}**")

    lines.extend(["", "## Contacts by country", ""])
    for country, count in countries.most_common(15):
        lines.append(f"- {country}: **{count}**")

    lines.extend(["", "## Contacts by source type (path type)", ""])
    for stype, count in source_types.most_common(20):
        lines.append(f"- {stype}: **{count}**")

    lines.extend(["", "## Top 20 source domains", ""])
    for domain, count in source_domains.most_common(20):
        lines.append(f"- {domain}: **{count}**")

    lines.extend(["", "## Top 20 failure reasons", ""])
    for reason, count in failure_reasons.most_common(20):
        lines.append(f"- {reason}: **{count}**")

    lines.extend(["", "## Organizations by level", ""])
    for level, count in sorted(levels.items(), key=lambda x: -x[1])[:15]:
        lines.append(f"- {level}: **{count}**")

    if OUTPUT_FINAL_MANUAL_REVIEW_SUMMARY.exists():
        lines.extend([
            "",
            "## Final manual review analysis",
            "",
            f"See `{OUTPUT_FINAL_MANUAL_REVIEW_SUMMARY.name}` for reason breakdown.",
        ])

    if OUTPUT_CONTACT_LAKE_QUALITY_REPORT.exists():
        lines.extend([
            "",
            "## Contact lake quality",
            "",
            f"See `{OUTPUT_CONTACT_LAKE_QUALITY_REPORT.name}` for dedup and quality audit.",
        ])

    lines.extend([
        "",
        "## Next 50 organizations to manually review",
        "",
    ])
    for i, row in enumerate(top_review, 1):
        lines.append(
            f"{i}. **{row.get('organization_name', '')}** ({row.get('opportunity_level', '')}) — "
            f"{row.get('failure_reason', '')}"
        )

    lines.extend([
        "",
        "## Recommended next crawl commands",
        "",
        "```bash",
        "cd tools/football-contact-engine",
        "python run.py --resolve-manual-review --input-csv outputs/athlete_manual_review_targets.csv --max-orgs 46 --provider auto --delay 2",
        "python run.py --dedupe-contact-lake",
        "python run.py --rank-contact-lake --input-csv outputs/contact_lake_deduped.csv",
        "python run.py --build-athlete-opportunity-map --athlete-csv data/current_athlete_targets_template.csv --max-targets 100 --include-fallbacks",
        "python run.py --build-weekly-package",
        "python run.py --export-workbook",
        "```",
        "",
        f"## Recommended next validation date",
        "",
        f"**{next_validation}**",
        "",
    ])

    OUTPUT_CONTACT_COVERAGE_DASHBOARD.write_text("\n".join(lines), encoding="utf-8")

    return {
        "organizations": len(orgs),
        "contacts": len(contacts),
        "athlete_ready": len(athlete_ready),
        "unresolved": len(unresolved),
        "manual_review": len(manual_org_ids),
    }
