"""XLSX workbook export for Football Opportunity Graph."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

from ..config import (
    OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ATHLETE_OUTREACH_DRAFTS,
    OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
    OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED,
    OUTPUT_CONTACT_LAKE_MANUAL_REVIEW,
    OUTPUT_CONTACT_LAKE_STALE_CONTACTS,
    OUTPUT_CONTACT_COVERAGE_DASHBOARD,
    OUTPUT_CONTACT_RESOLUTION_LOG,
    OUTPUT_COUNTS_JSON,
    OUTPUT_COUNTS_MD,
    OUTPUT_ORGANIZATION_HYDRATION_REPORT,
    OUTPUT_REBUILD_CHECKPOINTS_DIR,
    OUTPUT_REBUILD_LOG,
    OUTPUT_RESOLVED_MANUAL_REVIEW_CONTACTS,
    OUTPUT_RESOLVED_MANUAL_REVIEW_ORGANIZATIONS,
    OUTPUT_SITEMAP_CONTACT_CANDIDATES,
    OUTPUT_SOURCE_REGISTRY_EXPANDED,
    OUTPUT_TARGET_EXPANSION_REPORT,
    OUTPUT_UNRESOLVED_ORGANIZATIONS,
    OUTPUT_URGENT_ATHLETE_BOARD,
    OUTPUT_URGENT_OUTREACH_DRAFTS,
    OUTPUT_WORKBOOK,
    SOURCE_REGISTRY_PATH,
    ensure_dirs,
)
from ..csv_io import read_csv
from ..output_protection import count_csv_rows


def export_workbook() -> dict[str, str | int | bool]:
    ensure_dirs()
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font
    except ImportError:
        return {"success": False, "error": "openpyxl not installed", "path": str(OUTPUT_WORKBOOK)}

    wb = Workbook()
    header_font = Font(bold=True)

    def write_sheet(name: str, rows: list[dict[str, str]], max_cols: int = 30) -> None:
        ws = wb.create_sheet(title=name[:31])
        if not rows:
            ws.append(["No data"])
            return
        headers = list(rows[0].keys())[:max_cols]
        ws.append(headers)
        for cell in ws[1]:
            cell.font = header_font
        for row in rows:
            ws.append([row.get(h, "") for h in headers])

    wb.remove(wb.active)

    orgs = read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS) or read_csv(Path(__file__).parent.parent.parent / "outputs" / "discovered_organizations.csv")
    contacts = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS) or read_csv(Path(__file__).parent.parent.parent / "outputs" / "football_contacts.csv")
    opps = read_csv(OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES) or read_csv(Path(__file__).parent.parent.parent / "outputs" / "football_opportunities.csv")
    athlete_ready = read_csv(OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS)
    stale = read_csv(OUTPUT_CONTACT_LAKE_STALE_CONTACTS)
    manual = read_csv(OUTPUT_CONTACT_LAKE_MANUAL_REVIEW)
    registry = read_csv(OUTPUT_SOURCE_REGISTRY_EXPANDED) or read_csv(SOURCE_REGISTRY_PATH)
    athlete_board = read_csv(OUTPUT_ATHLETE_BEST_25_TARGETS) or read_csv(OUTPUT_URGENT_ATHLETE_BOARD)
    outreach = read_csv(OUTPUT_ATHLETE_OUTREACH_DRAFTS) or read_csv(OUTPUT_URGENT_OUTREACH_DRAFTS)
    best_paths = read_csv(OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS)

    athlete_ready_count = len(athlete_ready)
    levels = Counter(r.get("opportunity_level", "") for r in orgs)
    countries = Counter(r.get("country", "") for r in orgs if r.get("country"))
    football_types = Counter(r.get("football_type", "") for r in orgs)
    next_validation = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")

    dashboard = wb.create_sheet("Dashboard", 0)
    dashboard.append(["Football Opportunity Graph — Dashboard"])
    dashboard.append([])
    dashboard["A3"] = "Metric"
    dashboard["B3"] = "Count"
    dashboard["A3"].font = header_font
    dashboard["B3"].font = header_font
    metrics = [
        ("Total organizations", len(orgs)),
        ("Total contacts collected", len(contacts)),
        ("Athlete-ready contacts", athlete_ready_count),
        ("Stale contacts", len(stale)),
        ("Manual review rows", len(manual)),
        ("Opportunities", len(opps)),
        ("Rebuild checkpoints", (
            len(list(OUTPUT_REBUILD_CHECKPOINTS_DIR.glob("contact_lake_rebuild_batch_*.csv")))
            if OUTPUT_REBUILD_CHECKPOINTS_DIR.exists() else 0
        )),
        ("Contact lake rows (deduped)", count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)),
        ("Recommended next validation", next_validation),
    ]
    for i, (label, val) in enumerate(metrics, start=4):
        dashboard[f"A{i}"] = label
        dashboard[f"B{i}"] = val
    row = 11
    dashboard[f"A{row}"] = "By opportunity level"
    dashboard[f"A{row}"].font = header_font
    row += 1
    for level, count in sorted(levels.items()):
        dashboard[f"A{row}"] = level
        dashboard[f"B{row}"] = count
        row += 1
    row += 1
    dashboard[f"A{row}"] = "By football type"
    dashboard[f"A{row}"].font = header_font
    row += 1
    for ftype, count in sorted(football_types.items()):
        dashboard[f"A{row}"] = ftype
        dashboard[f"B{row}"] = count
        row += 1
    row += 1
    dashboard[f"A{row}"] = "By country"
    dashboard[f"A{row}"].font = header_font
    row += 1
    for country, count in sorted(countries.items()):
        dashboard[f"A{row}"] = country
        dashboard[f"B{row}"] = count
        row += 1

    write_sheet("Athlete Ready Contacts", athlete_ready)
    write_sheet("Complete Contact Lake", contacts)
    hydrated = read_csv(OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED) or orgs
    write_sheet("Hydrated Organizations", hydrated)
    write_sheet("Organizations", orgs)
    write_sheet("Opportunities", opps)
    write_sheet("Stale Contacts", stale)
    write_sheet("Manual Review", manual)
    write_sheet("Source Registry", registry)
    write_sheet("Athlete Target Board", athlete_board)
    write_sheet("Outreach Drafts", outreach)
    write_sheet("Best Contact Paths", best_paths)

    expansion_report = OUTPUT_TARGET_EXPANSION_REPORT
    if expansion_report.exists():
        exp_ws = wb.create_sheet("Target Expansion Report")
        for line in expansion_report.read_text(encoding="utf-8").splitlines()[:120]:
            exp_ws.append([line])
    hydration_report = OUTPUT_ORGANIZATION_HYDRATION_REPORT
    if hydration_report.exists():
        hyd_ws = wb.create_sheet("Org Hydration Report")
        for line in hydration_report.read_text(encoding="utf-8").splitlines()[:80]:
            hyd_ws.append([line])

    # RC-7 tabs
    coverage_dashboard_text = ""
    if OUTPUT_CONTACT_COVERAGE_DASHBOARD.exists():
        coverage_dashboard_text = OUTPUT_CONTACT_COVERAGE_DASHBOARD.read_text(encoding="utf-8")
    coverage_ws = wb.create_sheet("Contact Coverage Dashboard")
    for line in coverage_dashboard_text.splitlines()[:100]:
        coverage_ws.append([line])

    write_sheet("Resolved Manual Review", read_csv(OUTPUT_RESOLVED_MANUAL_REVIEW_ORGANIZATIONS))
    write_sheet("Unresolved Organizations", read_csv(OUTPUT_UNRESOLVED_ORGANIZATIONS))
    write_sheet("Contact Resolution Log", read_csv(OUTPUT_CONTACT_RESOLUTION_LOG))
    write_sheet("Sitemap Candidates", read_csv(OUTPUT_SITEMAP_CONTACT_CANDIDATES))
    write_sheet("Rebuild Log", read_csv(OUTPUT_REBUILD_LOG))

    checkpoint_rows: list[dict[str, str]] = []
    if OUTPUT_REBUILD_CHECKPOINTS_DIR.exists():
        for cp in sorted(OUTPUT_REBUILD_CHECKPOINTS_DIR.glob("contact_lake_rebuild_batch_*.csv")):
            checkpoint_rows.append({
                "checkpoint_file": cp.name,
                "rows": str(count_csv_rows(cp)),
                "modified": datetime.fromtimestamp(cp.stat().st_mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            })
    write_sheet("Checkpoints", checkpoint_rows)

    instructions = wb.create_sheet("Import Instructions")
    instructions.append(["Import Instructions"])
    instructions.append(["1. Athlete Ready Contacts — safe for athlete outreach planning"])
    instructions.append(["2. Complete Contact Lake — all public source-linked contacts"])
    instructions.append(["3. Stale/Manual Review — do not recommend to athletes"])
    instructions.append(["4. Google Sheets CSVs in outputs/ for direct import"])

    safety = wb.create_sheet("Safety Rules")
    safety.append(["Safety Rules"])
    safety.append(["No email or SMS is sent by this tool"])
    safety.append(["Draft-only outreach — human-reviewed"])
    safety.append(["No private/minor/parent contact data"])
    safety.append(["Every trusted row includes a source URL"])
    safety.append(["Stale contacts excluded from athlete-ready exports"])
    safety.append(["Fallback contacts labeled and used only when no better path exists"])

    wb.save(OUTPUT_WORKBOOK)
    return {"success": True, "path": str(OUTPUT_WORKBOOK), "tabs": len(wb.sheetnames)}
