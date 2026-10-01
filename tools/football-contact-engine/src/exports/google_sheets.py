"""Google Sheets export."""

from __future__ import annotations

from ..best_contact_path import select_best_contact_path_for_organization
from ..config import (
    OUTPUT_ATHLETE_TARGET_BOARD,
    OUTPUT_CONTACTS,
    OUTPUT_GOOGLE_ATHLETE_TARGET_BOARD,
    OUTPUT_GOOGLE_CONTACTS,
    OUTPUT_GOOGLE_MANUAL_REVIEW,
    OUTPUT_GOOGLE_OPPORTUNITIES,
    OUTPUT_GOOGLE_URGENT_ATHLETE_BOARD,
    OUTPUT_GOOGLE_VERIFIED_CONTACTS,
    OUTPUT_MANUAL_REVIEW,
    OUTPUT_OPPORTUNITIES,
    OUTPUT_ORGS,
    OUTPUT_URGENT_ATHLETE_BOARD,
    ensure_dirs,
)
from ..csv_io import (
    ATHLETE_TARGET_BOARD_FIELDS,
    CONTACT_FIELDNAMES,
    GOOGLE_VERIFIED_CONTACT_FIELDS,
    URGENT_ATHLETE_BOARD_FIELDS,
    read_csv,
    write_csv,
)
from ..types import row_to_contact, row_to_opportunity, row_to_org

GOOGLE_CONTACT_FIELDS = CONTACT_FIELDNAMES
GOOGLE_OPPORTUNITY_FIELDS = [
    "opportunity_id", "organization_id", "opportunity_type", "title", "description",
    "football_type", "opportunity_level", "eligibility_notes", "age_group",
    "gender_category", "location", "start_date", "end_date", "application_url",
    "registration_url", "contact_id", "source_url", "confidence", "last_verified_at", "notes",
    "opportunity_current_status", "application_deadline", "season_context", "next_action", "recheck_after",
]

EXCLUDED_VERIFICATION = frozenset({"stale", "do_not_use"})


def _is_fictional_row(row: dict[str, str]) -> bool:
    notes = row.get("notes", "").lower()
    name = row.get("organization_name", "").lower()
    return "fictional" in notes or "sample demo" in name


def export_google_sheets() -> None:
    ensure_dirs()
    contacts = read_csv(OUTPUT_CONTACTS)
    opps = read_csv(OUTPUT_OPPORTUNITIES)
    orgs = [row_to_org(r) for r in read_csv(OUTPUT_ORGS)]
    org_by_id = {o.organization_id: o for o in orgs}
    contact_objs = [row_to_contact(r) for r in contacts]
    opp_objs = [row_to_opportunity(r) for r in opps]

    sheet_contacts = [
        row for row in contacts
        if row.get("contact_allowed", "").lower() == "true"
        and row.get("verification_status", "") not in EXCLUDED_VERIFICATION
        and not _is_fictional_row(row)
    ]
    write_csv(OUTPUT_GOOGLE_CONTACTS, sheet_contacts, GOOGLE_CONTACT_FIELDS)
    write_csv(OUTPUT_GOOGLE_OPPORTUNITIES, opps, GOOGLE_OPPORTUNITY_FIELDS)

    verified_export: list[dict[str, str]] = []
    for row in contacts:
        if row.get("verification_status", "") in EXCLUDED_VERIFICATION:
            continue
        if _is_fictional_row(row):
            continue
        if row.get("athlete_use_allowed", "").lower() != "true" and row.get("contact_allowed", "").lower() != "true":
            continue
        org = org_by_id.get(row.get("organization_id", ""))
        if not org:
            continue
        org_contacts = [c for c in contact_objs if c.organization_id == org.organization_id]
        best = select_best_contact_path_for_organization(org, org_contacts, opp_objs)
        verified_export.append({
            "organization_name": row.get("organization_name", ""),
            "opportunity_level": row.get("opportunity_level", ""),
            "football_type": row.get("football_type", ""),
            "country": row.get("country", ""),
            "state_province": row.get("state_province", ""),
            "city": row.get("city", ""),
            "best_contact_path_type": best.get("best_contact_path_type", row.get("contact_path_type", "")),
            "contact_name": row.get("contact_name", ""),
            "title": row.get("title", ""),
            "email": row.get("email", ""),
            "phone": row.get("phone", ""),
            "contact_form_url": row.get("contact_form_url", ""),
            "staff_profile_url": row.get("staff_profile_url", ""),
            "source_url": row.get("source_url", ""),
            "verification_status": row.get("verification_status", ""),
            "contact_priority": row.get("contact_priority", ""),
            "athlete_use_allowed": row.get("athlete_use_allowed", row.get("contact_allowed", "")),
            "last_seen_at": row.get("last_seen_at", row.get("last_verified_at", "")),
            "recheck_after": row.get("recheck_after", ""),
            "why_this_contact": best.get("why_this_contact", row.get("verification_notes", "")),
            "warnings": best.get("warnings", ""),
            "notes": row.get("notes", ""),
        })
    write_csv(OUTPUT_GOOGLE_VERIFIED_CONTACTS, verified_export, GOOGLE_VERIFIED_CONTACT_FIELDS)

    if OUTPUT_ATHLETE_TARGET_BOARD.exists():
        board = read_csv(OUTPUT_ATHLETE_TARGET_BOARD)
        if board:
            write_csv(OUTPUT_GOOGLE_ATHLETE_TARGET_BOARD, board, ATHLETE_TARGET_BOARD_FIELDS)
    if OUTPUT_URGENT_ATHLETE_BOARD.exists():
        urgent = read_csv(OUTPUT_URGENT_ATHLETE_BOARD)
        if urgent:
            write_csv(OUTPUT_GOOGLE_URGENT_ATHLETE_BOARD, urgent, URGENT_ATHLETE_BOARD_FIELDS)

    manual = read_csv(OUTPUT_MANUAL_REVIEW)
    if manual:
        from ..csv_io import MANUAL_REVIEW_FIELDNAMES
        write_csv(OUTPUT_GOOGLE_MANUAL_REVIEW, manual, MANUAL_REVIEW_FIELDNAMES)
