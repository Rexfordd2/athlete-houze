"""Pipeline orchestration for discovery, crawl, and export."""

from __future__ import annotations

import zipfile
from collections import Counter
from pathlib import Path
from typing import Optional

from .adapters import get_adapter
from .adapters.contact_page_adapter import ContactPageAdapter
from .confidence import score_contact, score_opportunity, score_organization
from .config import (
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACTS,
    OUTPUT_COVERAGE,
    OUTPUT_GOOGLE_CONTACTS,
    OUTPUT_GOOGLE_OPPORTUNITIES,
    OUTPUT_IMPORT_REPORT,
    OUTPUT_MANUAL_REVIEW,
    OUTPUT_OPPORTUNITIES,
    OUTPUT_ORGS,
    OUTPUT_RUN_LOG,
    OUTPUT_STARTER_PACK_CONTACTS,
    OUTPUT_STARTER_PACK_OPPORTUNITIES,
    OUTPUT_STARTER_PACK_ORGANIZATIONS,
    OUTPUT_ZIP,
    OUTPUT_NIL_CONTACTS,
    OUTPUT_NIL_SCHOOLS,
    ensure_dirs,
)
from .output_protection import (
    backup_outputs_before_write,
    is_expanded_contact_lake,
)
from .csv_io import (
    CONTACT_FIELDNAMES,
    MANUAL_REVIEW_FIELDNAMES,
    OPPORTUNITY_FIELDNAMES,
    ORG_FIELDNAMES,
    RUN_LOG_FIELDNAMES,
    read_csv,
    write_csv,
)
from .contact_lake import sync_lake_from_engine
from .exports.google_sheets import export_google_sheets
from .exports.nil_roster import export_nil_roster
from .registry import filter_sources_by_scope, load_source_registry
from .search_enrichment import enrich_from_search
from .starter_pack import build_starter_pack
from .types import (
    AdapterResult,
    FootballContact,
    FootballOpportunity,
    FootballOrganization,
    ManualReviewRow,
    RunLogEntry,
    utc_now_iso,
)


def dedupe_contacts(contacts: list[FootballContact]) -> list[FootballContact]:
    seen: set[str] = set()
    out: list[FootballContact] = []
    for c in contacts:
        key = "|".join([
            c.organization_id.lower(),
            c.contact_name.lower(),
            c.email.lower(),
            c.contact_form_url.lower(),
            c.source_url.lower(),
        ])
        if key in seen:
            continue
        seen.add(key)
        out.append(c)
    return out


def dedupe_orgs(orgs: list[FootballOrganization]) -> list[FootballOrganization]:
    seen: set[str] = set()
    out: list[FootballOrganization] = []
    for o in orgs:
        key = f"{o.organization_name.lower()}|{o.source_url.lower()}"
        if key in seen:
            continue
        seen.add(key)
        out.append(o)
    return out


def merge_results(*results: AdapterResult) -> AdapterResult:
    merged = AdapterResult()
    for r in results:
        merged.organizations.extend(r.organizations)
        merged.contacts.extend(r.contacts)
        merged.opportunities.extend(r.opportunities)
        merged.manual_reviews.extend(r.manual_reviews)
        merged.logs.extend(r.logs)
    merged.organizations = dedupe_orgs(merged.organizations)
    merged.contacts = dedupe_contacts(merged.contacts)
    return merged


def write_all_outputs(
    orgs: list[FootballOrganization],
    contacts: list[FootballContact],
    opps: list[FootballOpportunity],
    reviews: list[ManualReviewRow],
    logs: list[RunLogEntry],
) -> None:
    ensure_dirs()
    write_csv(OUTPUT_ORGS, [o.to_row() for o in orgs], ORG_FIELDNAMES)
    write_csv(OUTPUT_CONTACTS, [c.to_row() for c in contacts], CONTACT_FIELDNAMES)
    write_csv(OUTPUT_OPPORTUNITIES, [o.to_row() for o in opps], OPPORTUNITY_FIELDNAMES)
    write_csv(OUTPUT_MANUAL_REVIEW, [r.to_row() for r in reviews], MANUAL_REVIEW_FIELDNAMES)
    write_csv(OUTPUT_RUN_LOG, [l.to_row() for l in logs], RUN_LOG_FIELDNAMES)
    _write_coverage_summary(orgs, contacts, opps, reviews)
    _write_import_report(orgs, contacts, opps, reviews)
    _write_zip_bundle()


def _write_coverage_summary(orgs, contacts, opps, reviews) -> None:
    levels = Counter(o.opportunity_level for o in orgs)
    rows = [{"metric": "organizations", "count": str(len(orgs)), "notes": ""}]
    rows.append({"metric": "contacts", "count": str(len(contacts)), "notes": ""})
    rows.append({"metric": "opportunities", "count": str(len(opps)), "notes": ""})
    rows.append({"metric": "manual_review", "count": str(len(reviews)), "notes": ""})
    for level, count in sorted(levels.items()):
        rows.append({"metric": f"level_{level}", "count": str(count), "notes": "organizations"})
    write_csv(OUTPUT_COVERAGE, rows, ["metric", "count", "notes"])


def _write_import_report(orgs, contacts, opps, reviews) -> None:
    from datetime import datetime, timedelta, timezone

    official = sum(1 for o in orgs if o.source_official)
    sample = sum(
        1
        for o in orgs
        if "sample" in o.organization_name.lower() or "fictional" in o.notes.lower()
    )
    source_linked = sum(1 for o in orgs if o.source_url)
    contact_allowed = sum(1 for c in contacts if c.contact_allowed)
    outreach_allowed = sum(1 for c in contacts if c.outreach_allowed)

    level_counts = Counter(o.opportunity_level for o in orgs)
    football_type_counts = Counter(o.football_type for o in orgs)
    country_counts = Counter(o.country for o in orgs if o.country)
    state_counts = Counter(o.state_province for o in orgs if o.state_province)

    next_validation = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")

    lines = [
        "# Football Opportunity Engine — Import Report",
        "",
        f"Generated: {utc_now_iso()}",
        "",
        "> **Coverage pass 1** — starter data for football pathways. Not globally complete. Verify every row before use.",
        "",
        "## Totals",
        "",
        f"- Organizations: **{len(orgs)}**",
        f"- Contacts: **{len(contacts)}**",
        f"- Opportunities: **{len(opps)}**",
        "",
        "## Counts by opportunity level",
        "",
    ]
    for level, count in sorted(level_counts.items()):
        lines.append(f"- {level}: **{count}**")
    lines.extend(
        [
            "",
            "## Counts by football type",
            "",
        ]
    )
    for ftype, count in sorted(football_type_counts.items()):
        lines.append(f"- {ftype}: **{count}**")
    lines.extend(
        [
            "",
            "## Geography (where available)",
            "",
            "### Countries",
            "",
        ]
    )
    for country, count in sorted(country_counts.items()):
        lines.append(f"- {country}: **{count}**")
    lines.extend(["", "### States / provinces", ""])
    for state, count in sorted(state_counts.items(), key=lambda x: (-x[1], x[0])):
        lines.append(f"- {state}: **{count}**")
    lines.extend(
        [
            "",
            "## Contact and outreach posture",
            "",
            f"- Source-linked rows: **{source_linked}** ({official} marked official)",
            f"- contact_allowed=true: **{contact_allowed}**",
            f"- outreach_allowed=true: **{outreach_allowed}**",
            f"- Manual review rows: **{len(reviews)}**",
            f"- Sample/fictional rows: **{sample}**",
            "",
            "## Safety",
            "",
            "- No email or SMS is sent by this tool.",
            "- Outreach is draft-only and human-reviewed.",
            "- Every trusted row includes a source URL.",
            "- `contact_allowed=false` rows are excluded from Google Sheets contact export.",
            "- No invented real emails — fictional sample rows use example.com only.",
            "- No private, minor, or parent contact data.",
            "- Individual outreach only — no bulk messaging.",
            "",
            "## Known limitations",
            "",
            "- Pass 1 coverage — not global completeness.",
            "- Contact data can become stale; re-verify source URLs before outreach.",
            "- Honor removal and do-not-contact requests.",
            "- No automatic outreach functionality in MVP.",
            "",
            f"## Recommended next validation date",
            "",
            f"**{next_validation}** (30 days from generation)",
            "",
            "## NIL Roster import",
            "",
            "Import `nil_roster_school_directory.csv` and `nil_roster_football_contacts.csv`.",
            "",
            "## Google Sheets import",
            "",
            "Import `google_sheets_contacts.csv` and `google_sheets_opportunities.csv`.",
            "",
        ]
    )
    OUTPUT_IMPORT_REPORT.write_text("\n".join(lines), encoding="utf-8")


def _write_zip_bundle() -> None:
    files = [
        OUTPUT_ORGS, OUTPUT_CONTACTS, OUTPUT_OPPORTUNITIES, OUTPUT_MANUAL_REVIEW,
        OUTPUT_RUN_LOG, OUTPUT_COVERAGE, OUTPUT_NIL_SCHOOLS, OUTPUT_NIL_CONTACTS,
        OUTPUT_GOOGLE_CONTACTS, OUTPUT_GOOGLE_OPPORTUNITIES, OUTPUT_IMPORT_REPORT,
    ]
    with zipfile.ZipFile(OUTPUT_ZIP, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in files:
            if f.exists():
                zf.write(f, arcname=f.name)


def build_seeds(*, scope: str = "all", max_sources: int = 10, delay: float = 0, render_js: bool = False) -> AdapterResult:
    sources = filter_sources_by_scope(load_source_registry(), scope)[:max_sources]
    results: list[AdapterResult] = []
    for source in sources:
        adapter = get_adapter(source.get("adapter_name", ""))
        results.append(adapter.discover(source, delay=delay, render_js=render_js, max_items=50))
    return merge_results(*results)


def crawl_contacts(
    input_csv: Path,
    *,
    delay: float = 0,
    render_js: bool = False,
    max_items: int = 50,
) -> AdapterResult:
    rows = read_csv(input_csv)
    adapter = ContactPageAdapter()
    crawl_result = adapter.crawl_organizations(rows, delay=delay, render_js=render_js, max_items=max_items)
    return crawl_result


def write_verified_starter_pack(*, force_overwrite: bool = False) -> AdapterResult:
    import logging

    log = logging.getLogger("football-contact-engine")
    orgs, contacts, opps = build_starter_pack()
    result = AdapterResult(organizations=orgs, contacts=contacts, opportunities=opps)
    result.logs.append(RunLogEntry(command="write-verified-starter-pack", status="ok", message=f"orgs={len(orgs)} contacts={len(contacts)} opps={len(opps)}"))

    write_csv(OUTPUT_STARTER_PACK_ORGANIZATIONS, [o.to_row() for o in orgs], ORG_FIELDNAMES)
    write_csv(OUTPUT_STARTER_PACK_CONTACTS, [c.to_row() for c in contacts], CONTACT_FIELDNAMES)
    write_csv(OUTPUT_STARTER_PACK_OPPORTUNITIES, [o.to_row() for o in opps], OPPORTUNITY_FIELDNAMES)

    if is_expanded_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) and not force_overwrite:
        from .output_protection import count_csv_rows

        lake_rows = count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
        log.warning(
            "Expanded contact lake detected (%d rows). Starter pack written to starter_pack_*.csv only. "
            "Pass --force-overwrite to replace expanded outputs.",
            lake_rows,
        )
        append_logs(result.logs)
        return result

    if is_expanded_contact_lake(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) and force_overwrite:
        backup_outputs_before_write(label="pre_starter_overwrite")
        log.warning("Overwriting expanded contact lake outputs (--force-overwrite).")

    write_all_outputs(orgs, contacts, opps, [], result.logs)
    sync_lake_from_engine()
    export_google_sheets()
    export_nil_roster()
    return result


def run_search_enrich(input_csv: Path, *, provider: str = "bing") -> AdapterResult:
    rows = read_csv(input_csv)
    enriched, reviews, logs = enrich_from_search(rows, provider=provider)
    result = AdapterResult(manual_reviews=reviews, logs=logs)
    if enriched:
        write_csv(input_csv.parent / "search_enrichment_results.csv", enriched, list(enriched[0].keys()))
    append_logs(logs)
    append_reviews(reviews)
    return result


def starter_run() -> AdapterResult:
    build_source_registry()
    pack = write_verified_starter_pack()
    seeds = build_seeds(scope="all", max_sources=5, delay=0)
    orgs = dedupe_orgs(pack.organizations + seeds.organizations)
    write_all_outputs(orgs, pack.contacts, pack.opportunities, seeds.manual_reviews, pack.logs + seeds.logs)
    export_google_sheets()
    export_nil_roster()
    return merge_results(pack, seeds)


def live_run(*, scope: str = "all", render_js: bool = False, delay: float = 2, max_sources: int = 20) -> AdapterResult:
    build_source_registry()
    pack = write_verified_starter_pack()
    seeds = build_seeds(scope=scope, max_sources=max_sources, delay=delay, render_js=render_js)
    orgs = dedupe_orgs(pack.organizations + seeds.organizations)
    org_rows = [o.to_row() for o in orgs]
    write_csv(OUTPUT_ORGS, org_rows, ORG_FIELDNAMES)
    crawl = crawl_contacts(OUTPUT_ORGS, delay=delay, render_js=render_js, max_items=30)
    contacts = dedupe_contacts(pack.contacts + crawl.contacts)
    opps = pack.opportunities + crawl.opportunities
    reviews = seeds.manual_reviews + crawl.manual_reviews
    logs = pack.logs + seeds.logs + crawl.logs
    logs.append(RunLogEntry(command="live-run", status="ok", message=f"coverage pass 1: orgs={len(orgs)} contacts={len(contacts)} opps={len(opps)}"))
    write_all_outputs(orgs, contacts, opps, reviews, logs)
    export_google_sheets()
    export_nil_roster()
    return AdapterResult(organizations=orgs, contacts=contacts, opportunities=opps, manual_reviews=reviews, logs=logs)


def append_logs(logs: list[RunLogEntry]) -> None:
    append_csv_rows(OUTPUT_RUN_LOG, [l.to_row() for l in logs], RUN_LOG_FIELDNAMES)


def append_reviews(reviews: list[ManualReviewRow]) -> None:
    append_csv_rows(OUTPUT_MANUAL_REVIEW, [r.to_row() for r in reviews], MANUAL_REVIEW_FIELDNAMES)


def append_csv_rows(path: Path, rows: list[dict], fieldnames: list[str]) -> None:
    from .csv_io import append_csv
    append_csv(path, rows, fieldnames)
