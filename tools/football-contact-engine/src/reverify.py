"""Re-verify contacts against live source pages."""

from __future__ import annotations

from pathlib import Path

from .config import (
    OUTPUT_CONTACTS,
    OUTPUT_CONTACT_REVERIFICATION_LOG,
    OUTPUT_MANUAL_REVIEW,
    OUTPUT_STALE_CONTACTS,
    OUTPUT_VERIFIED_CONTACTS,
    ensure_dirs,
)
from .csv_io import (
    CONTACT_FIELDNAMES,
    MANUAL_REVIEW_FIELDNAMES,
    REVERIFICATION_LOG_FIELDNAMES,
    read_csv,
    write_csv,
)
from .source_snapshots import append_snapshot, fetch_source_snapshot
from .types import FootballContact, ManualReviewRow, row_to_contact, utc_now_iso
from .verification import verify_contact_row


def reverify_contacts(
    input_csv: Path,
    *,
    delay: float = 1.0,
    render_js: bool = False,
    skip_fetch: bool = False,
) -> dict[str, int]:
    """Re-fetch source URLs and update verification status."""
    ensure_dirs()
    rows = read_csv(input_csv)
    contacts = [row_to_contact(r) for r in rows]
    now = utc_now_iso()

    verified_rows: list[dict[str, str]] = []
    stale_rows: list[dict[str, str]] = []
    manual_rows: list[dict[str, str]] = []
    log_rows: list[dict[str, str]] = []
    updated_contacts: list[dict[str, str]] = []

    seen_urls: dict[str, dict] = {}

    for contact in contacts:
        prev_status = contact.verification_status
        snapshot_dict = None

        if contact.source_url and not skip_fetch:
            if contact.source_url in seen_urls:
                snapshot_dict = seen_urls[contact.source_url]
            else:
                snap = fetch_source_snapshot(contact.source_url, delay=delay, render_js=render_js)
                append_snapshot(snap)
                snapshot_dict = snap.as_dict()
                seen_urls[contact.source_url] = snapshot_dict
                if snap.page_hash:
                    contact.source_page_hash = snap.page_hash

        verify_contact_row(contact, source_snapshot=snapshot_dict)
        contact.last_seen_at = now
        contact.last_verified_at = now
        contact.recheck_after = contact.recheck_after or now

        row = contact.to_row()
        updated_contacts.append(row)

        log_rows.append({
            "contact_id": contact.contact_id,
            "organization_name": contact.organization_name,
            "source_url": contact.source_url,
            "previous_status": prev_status,
            "new_status": contact.verification_status,
            "stale_reason": contact.stale_reason,
            "checked_at": now,
            "notes": contact.verification_notes,
        })

        if contact.verification_status in ("verified_current", "verified_recent", "fallback_only"):
            verified_rows.append(row)
        elif contact.verification_status == "stale":
            stale_rows.append(row)
        elif contact.verification_status == "manual_review":
            manual_rows.append({
                "review_id": f"rev-{contact.contact_id}",
                "attempted_url": contact.source_url,
                "source_id": contact.organization_id,
                "organization_name": contact.organization_name,
                "reason": contact.stale_reason or "manual_review",
                "category": "reverification",
                "created_at": now,
                "notes": contact.verification_notes,
            })

    write_csv(input_csv, updated_contacts, CONTACT_FIELDNAMES)
    write_csv(OUTPUT_CONTACTS, updated_contacts, CONTACT_FIELDNAMES)
    write_csv(OUTPUT_VERIFIED_CONTACTS, verified_rows, CONTACT_FIELDNAMES)
    write_csv(OUTPUT_STALE_CONTACTS, stale_rows, CONTACT_FIELDNAMES)
    write_csv(OUTPUT_CONTACT_REVERIFICATION_LOG, log_rows, REVERIFICATION_LOG_FIELDNAMES)

    if manual_rows:
        existing = read_csv(OUTPUT_MANUAL_REVIEW)
        write_csv(OUTPUT_MANUAL_REVIEW, existing + manual_rows, MANUAL_REVIEW_FIELDNAMES)

    return {
        "total": len(contacts),
        "verified": len(verified_rows),
        "stale": len(stale_rows),
        "manual_review": len(manual_rows),
    }
