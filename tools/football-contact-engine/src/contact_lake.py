"""Complete Contact Lake — store every public contact, rank athlete-ready subset."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from .best_contact_path import select_best_contact_path_for_organization
from .config import (
    OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_LAKE_COVERAGE_REPORT,
    OUTPUT_CONTACT_LAKE_MANUAL_REVIEW,
    OUTPUT_CONTACT_LAKE_SOURCE_SNAPSHOTS,
    OUTPUT_CONTACT_LAKE_STALE_CONTACTS,
    OUTPUT_CONTACTS,
    OUTPUT_MANUAL_REVIEW,
    OUTPUT_OPPORTUNITIES,
    OUTPUT_ORGS,
    OUTPUT_SOURCE_SNAPSHOTS,
    ensure_dirs,
)
from .csv_io import (
    CONTACT_FIELDNAMES,
    GOOGLE_VERIFIED_CONTACT_FIELDS,
    MANUAL_REVIEW_FIELDNAMES,
    OPPORTUNITY_FIELDNAMES,
    ORG_FIELDNAMES,
    SOURCE_SNAPSHOT_FIELDNAMES,
    read_csv,
    write_csv,
)
from .types import FootballContact, FootballOpportunity, FootballOrganization, row_to_contact, row_to_opportunity, row_to_org, utc_now_iso
from .verification import PATH_TYPE_RANK, get_athlete_use_status, verify_contact_row, verify_organization_contact_paths


def _load_contacts_from(path: Path) -> list[FootballContact]:
    return [row_to_contact(r) for r in read_csv(path)]


def _load_orgs_from(path: Path) -> list[FootballOrganization]:
    return [row_to_org(r) for r in read_csv(path)]


def _load_opps_from(path: Path) -> list[FootballOpportunity]:
    return [row_to_opportunity(r) for r in read_csv(path)]


def write_contact_lake(
    orgs: list[FootballOrganization],
    contacts: list[FootballContact],
    opps: list[FootballOpportunity],
    reviews: list | None = None,
) -> dict[str, int]:
    """Write Complete Contact Lake outputs — includes all public source-linked rows."""
    from .output_protection import backup_contact_lake_before_write

    ensure_dirs()
    if contacts:
        backup_contact_lake_before_write()
    for c in contacts:
        if not c.contact_path_type or c.contact_path_type == "unknown":
            verify_contact_row(c)

    write_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS, [o.to_row() for o in orgs], ORG_FIELDNAMES)
    write_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS, [c.to_row() for c in contacts], CONTACT_FIELDNAMES)
    write_csv(OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES, [o.to_row() for o in opps], OPPORTUNITY_FIELDNAMES)

    if reviews:
        write_csv(
            OUTPUT_CONTACT_LAKE_MANUAL_REVIEW,
            [r.to_row() if hasattr(r, "to_row") else r for r in reviews],
            MANUAL_REVIEW_FIELDNAMES,
        )
    elif OUTPUT_MANUAL_REVIEW.exists():
        write_csv(OUTPUT_CONTACT_LAKE_MANUAL_REVIEW, read_csv(OUTPUT_MANUAL_REVIEW), MANUAL_REVIEW_FIELDNAMES)

    if OUTPUT_SOURCE_SNAPSHOTS.exists():
        write_csv(OUTPUT_CONTACT_LAKE_SOURCE_SNAPSHOTS, read_csv(OUTPUT_SOURCE_SNAPSHOTS), SOURCE_SNAPSHOT_FIELDNAMES)

    stale = [c for c in contacts if c.verification_status == "stale" or c.stale_reason]
    write_csv(OUTPUT_CONTACT_LAKE_STALE_CONTACTS, [c.to_row() for c in stale], CONTACT_FIELDNAMES)

    _write_coverage_report(orgs, contacts, opps)

    return {
        "organizations": len(orgs),
        "contacts": len(contacts),
        "opportunities": len(opps),
        "stale": len(stale),
        "manual_review": len(reviews or []),
    }


def _write_coverage_report(
    orgs: list[FootballOrganization],
    contacts: list[FootballContact],
    opps: list[FootballOpportunity],
) -> None:
    levels = Counter(o.opportunity_level for o in orgs)
    countries = Counter(o.country for o in orgs if o.country)
    football_types = Counter(o.football_type for o in orgs)
    path_types = Counter(c.contact_path_type for c in contacts)
    athlete_ready = sum(1 for c in contacts if get_athlete_use_status(c))
    fallback = sum(1 for c in contacts if c.verification_status == "fallback_only")
    stale = sum(1 for c in contacts if c.verification_status == "stale")
    manual = sum(1 for c in contacts if c.verification_status == "manual_review")
    next_validation = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")

    lines = [
        "# Complete Contact Lake — Coverage Report",
        "",
        f"Generated: {utc_now_iso()}",
        "",
        "> **Not globally complete.** Every source-linked public contact is stored here.",
        "> Athlete-safe exports are filtered separately.",
        "",
        "## Totals",
        "",
        f"- Organizations: **{len(orgs)}**",
        f"- All contacts collected: **{len(contacts)}**",
        f"- Athlete-ready contacts: **{athlete_ready}**",
        f"- Fallback contacts: **{fallback}**",
        f"- Stale contacts: **{stale}**",
        f"- Manual review: **{manual}**",
        f"- Opportunities: **{len(opps)}**",
        "",
        "## By opportunity level",
        "",
    ]
    for level, count in sorted(levels.items()):
        lines.append(f"- {level}: **{count}**")
    lines.extend(["", "## By football type", ""])
    for ftype, count in sorted(football_types.items()):
        lines.append(f"- {ftype}: **{count}**")
    lines.extend(["", "## By country", ""])
    for country, count in sorted(countries.items()):
        lines.append(f"- {country}: **{count}**")
    lines.extend(["", "## By contact path type", ""])
    for ptype, count in sorted(path_types.items(), key=lambda x: -x[1]):
        lines.append(f"- {ptype}: **{count}**")
    lines.extend([
        "",
        f"## Recommended next validation date",
        "",
        f"**{next_validation}**",
        "",
    ])
    OUTPUT_CONTACT_LAKE_COVERAGE_REPORT.write_text("\n".join(lines), encoding="utf-8")


def rank_contact_lake(input_csv: Optional[Path] = None) -> dict[str, int]:
    """Rank contacts from Complete Contact Lake into athlete-ready and filtered subsets."""
    ensure_dirs()
    lake_path = input_csv or OUTPUT_CONTACT_LAKE_ALL_CONTACTS
    if not lake_path.exists():
        lake_path = OUTPUT_CONTACTS

    contacts = _load_contacts_from(lake_path)
    orgs = _load_orgs_from(
        OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS if OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS.exists() else OUTPUT_ORGS
    )
    opps = _load_opps_from(OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES if OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES.exists() else OUTPUT_OPPORTUNITIES)

    org_map = {o.organization_id: o for o in orgs}
    for c in contacts:
        verify_contact_row(c, org_map.get(c.organization_id))

    athlete_ready: list[FootballContact] = []
    stale_rows: list[FootballContact] = []
    manual_rows: list[FootballContact] = []
    best_paths: list[dict[str, str]] = []

    for c in contacts:
        if c.verification_status == "stale" or c.stale_reason:
            stale_rows.append(c)
        elif c.verification_status == "manual_review":
            manual_rows.append(c)
        elif get_athlete_use_status(c):
            athlete_ready.append(c)

    # Best path per unique org ID in contact lake (RC-8)
    contacts_by_org: dict[str, list[FootballContact]] = {}
    for c in contacts:
        oid = c.organization_id or c.organization_name
        contacts_by_org.setdefault(oid, []).append(c)

    fallback_only_count = 0
    unresolved_count = 0

    for org_id, org_contacts in contacts_by_org.items():
        org = org_map.get(org_id)
        if not org:
            from .organization_hydration import _infer_org_from_contacts
            inferred_row = _infer_org_from_contacts(org_id, [c.to_row() for c in org_contacts])
            org = row_to_org(inferred_row)
            org_map[org_id] = org

        verify_organization_contact_paths(org, org_contacts, opps)
        best = select_best_contact_path_for_organization(org, org_contacts, opps)
        status = best.get("verification_status", "")

        if status in ("stale", "do_not_use"):
            unresolved_count += 1
            best_paths.append({
                "organization_id": org.organization_id,
                "organization_name": org.organization_name,
                "opportunity_level": org.opportunity_level,
                "best_contact_path_type": best.get("best_contact_path_type", ""),
                "best_contact_url": best.get("best_contact_url", ""),
                "best_contact_id": best.get("best_contact_id", ""),
                "verification_status": status or "unresolved",
                "contact_priority": best.get("priority", ""),
                "recheck_after": best.get("recheck_after", ""),
                "why_this_contact": best.get("why_this_contact", "Excluded — stale or do-not-use"),
                "warnings": best.get("warnings", "Not recommended for athlete outreach"),
            })
            continue

        if best.get("best_contact_id") or best.get("best_contact_url"):
            warnings = best.get("warnings", "")
            if status == "fallback_only":
                fallback_only_count += 1
                warnings = (warnings + " · fallback_only").strip(" ·")
            best_paths.append({
                "organization_id": org.organization_id,
                "organization_name": org.organization_name,
                "opportunity_level": org.opportunity_level,
                "best_contact_path_type": best.get("best_contact_path_type", ""),
                "best_contact_url": best.get("best_contact_url", ""),
                "best_contact_id": best.get("best_contact_id", ""),
                "verification_status": status,
                "contact_priority": best.get("priority", ""),
                "recheck_after": best.get("recheck_after", ""),
                "why_this_contact": best.get("why_this_contact", ""),
                "warnings": warnings,
            })
        else:
            unresolved_count += 1
            best_paths.append({
                "organization_id": org.organization_id,
                "organization_name": org.organization_name,
                "opportunity_level": org.opportunity_level,
                "best_contact_path_type": "",
                "best_contact_url": org.source_url or org.contact_url or "",
                "best_contact_id": "",
                "verification_status": "manual_review",
                "contact_priority": "",
                "recheck_after": "",
                "why_this_contact": "No athlete-usable contact path resolved — founder/operator review",
                "warnings": "unresolved",
            })

    athlete_ready.sort(key=lambda c: -PATH_TYPE_RANK.get(c.contact_path_type, 0))

    verified_rows = []
    for c in athlete_ready:
        row = {k: c.to_row().get(k, "") for k in GOOGLE_VERIFIED_CONTACT_FIELDS if k in c.to_row() or k in GOOGLE_VERIFIED_CONTACT_FIELDS}
        org = org_map.get(c.organization_id)
        row.setdefault("organization_name", c.organization_name)
        row.setdefault("opportunity_level", c.opportunity_level)
        row.setdefault("football_type", c.football_type)
        row.setdefault("country", c.country)
        row.setdefault("state_province", c.state_province)
        row.setdefault("city", c.city)
        row.setdefault("best_contact_path_type", c.contact_path_type)
        row.setdefault("contact_name", c.contact_name)
        row.setdefault("title", c.title)
        row.setdefault("email", c.email)
        row.setdefault("phone", c.phone)
        row.setdefault("contact_form_url", c.contact_form_url)
        row.setdefault("staff_profile_url", c.staff_profile_url)
        row.setdefault("source_url", c.source_url)
        row.setdefault("verification_status", c.verification_status)
        row.setdefault("contact_priority", c.contact_priority)
        row.setdefault("athlete_use_allowed", "true" if c.athlete_use_allowed else "false")
        row.setdefault("last_seen_at", c.last_seen_at)
        row.setdefault("recheck_after", c.recheck_after)
        row.setdefault("why_this_contact", c.verification_notes)
        row.setdefault("warnings", "Fallback only" if c.verification_status == "fallback_only" else "")
        row.setdefault("notes", c.notes)
        verified_rows.append(row)

    write_csv(OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS, verified_rows, GOOGLE_VERIFIED_CONTACT_FIELDS)
    write_csv(
        OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
        best_paths,
        [
            "organization_id", "organization_name", "opportunity_level",
            "best_contact_path_type", "best_contact_url", "best_contact_id",
            "verification_status", "contact_priority", "recheck_after",
            "why_this_contact", "warnings",
        ],
    )
    write_csv(OUTPUT_CONTACT_LAKE_STALE_CONTACTS, [c.to_row() for c in stale_rows], CONTACT_FIELDNAMES)
    write_csv(OUTPUT_CONTACT_LAKE_MANUAL_REVIEW, [c.to_row() for c in manual_rows], CONTACT_FIELDNAMES)

    return {
        "total": len(contacts),
        "athlete_ready": len(athlete_ready),
        "fallback": sum(1 for c in athlete_ready if c.verification_status == "fallback_only"),
        "stale": len(stale_rows),
        "manual_review": len(manual_rows),
        "best_paths": len(best_paths),
        "unique_org_ids": len(contacts_by_org),
        "fallback_only_paths": fallback_only_count,
        "unresolved_paths": unresolved_count,
    }


def sync_lake_from_engine() -> dict[str, int]:
    """Sync Complete Contact Lake from current engine outputs."""
    orgs = _load_orgs_from(OUTPUT_ORGS)
    contacts = _load_contacts_from(OUTPUT_CONTACTS)
    opps = _load_opps_from(OUTPUT_OPPORTUNITIES)
    reviews = read_csv(OUTPUT_MANUAL_REVIEW) if OUTPUT_MANUAL_REVIEW.exists() else []
    return write_contact_lake(orgs, contacts, opps, reviews)


def crawl_contact_lake(
    input_csv: Path,
    *,
    delay: float = 0,
    render_js: bool = False,
    max_items: int = 100,
) -> dict[str, int]:
    """Exhaustive contact crawl — collect all public contact paths per organization."""
    from .adapters.contact_page_adapter import ContactPageAdapter
    from .pipeline import dedupe_contacts, append_logs, append_reviews
    from .verification import verify_contact_row

    org_rows = read_csv(input_csv)
    adapter = ContactPageAdapter()
    result = adapter.crawl_organizations(org_rows, delay=delay, render_js=render_js, max_items=max_items)

    existing_contacts = _load_contacts_from(OUTPUT_CONTACTS)
    existing_opps = _load_opps_from(OUTPUT_OPPORTUNITIES)
    orgs = _load_orgs_from(OUTPUT_ORGS)

    all_contacts = dedupe_contacts(existing_contacts + result.contacts)
    all_opps = existing_opps + result.opportunities
    org_map = {o.organization_id: o for o in orgs}

    for c in all_contacts:
        verify_contact_row(c, org_map.get(c.organization_id))

    from .csv_io import write_csv as _write_csv
    _write_csv(OUTPUT_CONTACTS, [c.to_row() for c in all_contacts], CONTACT_FIELDNAMES)
    _write_csv(OUTPUT_OPPORTUNITIES, [o.to_row() for o in all_opps], OPPORTUNITY_FIELDNAMES)
    append_logs(result.logs)
    append_reviews(result.manual_reviews)

    lake_stats = write_contact_lake(orgs, all_contacts, all_opps, result.manual_reviews)
    return {
        "new_contacts": len(result.contacts),
        "total_contacts": lake_stats["contacts"],
        "opportunities": lake_stats["opportunities"],
        "manual_review": len(result.manual_reviews),
    }
