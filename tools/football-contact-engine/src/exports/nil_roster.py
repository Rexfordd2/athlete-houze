"""NIL Roster export."""

from __future__ import annotations

from ..config import OUTPUT_CONTACTS, OUTPUT_NIL_CONTACTS, OUTPUT_NIL_SCHOOLS, OUTPUT_ORGS, ensure_dirs
from ..csv_io import CONTACT_FIELDNAMES, ORG_FIELDNAMES, read_csv, write_csv

NIL_SCHOOL_FIELDS = [
    f for f in ORG_FIELDNAMES if f not in ("discovery_method", "source_type")
]
NIL_CONTACT_FIELDS = [
    f for f in CONTACT_FIELDNAMES if f not in ("source_official", "manual_review_reason")
]


def export_nil_roster() -> None:
    ensure_dirs()
    orgs = read_csv(OUTPUT_ORGS)
    contacts = read_csv(OUTPUT_CONTACTS)

    nil_contacts: list[dict[str, str]] = []
    for row in contacts:
        out = dict(row)
        if row.get("verification_status") == "stale":
            out["athlete_use_allowed"] = "false"
            out["contact_allowed"] = "false"
        if "fictional" in row.get("notes", "").lower():
            out["athlete_use_allowed"] = "false"
            out["contact_allowed"] = "false"
        nil_contacts.append(out)

    write_csv(OUTPUT_NIL_SCHOOLS, orgs, NIL_SCHOOL_FIELDS)
    write_csv(OUTPUT_NIL_CONTACTS, nil_contacts, NIL_CONTACT_FIELDS)
