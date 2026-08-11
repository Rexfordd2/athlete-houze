"""RC-7D Part 3: Checkpointed contact lake rebuild from discovery seeds."""

from __future__ import annotations

import hashlib
import logging
import shutil
from pathlib import Path

from .config import (
    OUTPUT_REBUILD_CHECKPOINTS_DIR,
    OUTPUT_REBUILD_LOG,
    OUTPUT_REBUILD_SEEDS,
    OUTPUT_REBUILD_WORKING,
    ensure_dirs,
)
from .contact_resolution import classify_contact_url, extract_contact_paths
from .csv_io import CONTACT_FIELDNAMES, append_csv, read_csv, write_csv
from .http_client import fetch_url, robots_allowed, source_domain
from .rc7d_freeze import freeze_rc7d_state
from .rebuild_seeds import build_rebuild_seeds
from .types import FootballContact, FootballOrganization, utc_now_iso

log = logging.getLogger("football-contact-engine")

REBUILD_LOG_FIELDS = [
    "batch_number", "organization_id", "organization_name", "candidate_url",
    "candidate_url_type", "status", "http_status", "contacts_found",
    "robots_allowed", "message", "timestamp",
]

CONTACT_RELEVANT_TYPES = frozenset({
    "football_staff", "staff_directory", "contact_page", "recruiting_questionnaire",
    "camps_tryout", "registration", "team_page", "federation_contact",
    "football_staff_directory", "team_contact_form", "recruiting_questionnaire",
    "tryout_registration", "league_registration", "football_operations",
    "general_athletics",
})


def _seed_to_org(seed: dict[str, str]) -> FootballOrganization:
    url = seed.get("candidate_url", "")
    url_type = seed.get("candidate_url_type", "")
    org = FootballOrganization(
        organization_id=seed.get("organization_id", ""),
        organization_name=seed.get("organization_name", ""),
        organization_type=seed.get("organization_type", "unknown"),
        football_type=seed.get("football_type", "unknown"),
        opportunity_level=seed.get("opportunity_level", "unknown"),
        country=seed.get("country", ""),
        state_province=seed.get("state_province", ""),
        city=seed.get("city", ""),
        source_url=seed.get("source_url", "") or url,
        source_official=True,
        discovery_method=seed.get("discovery_source", "rebuild_seed"),
    )
    if url_type in ("football_staff", "staff_directory"):
        org.staff_url = url
    elif url_type == "contact_page":
        org.contact_url = url
    elif url_type == "recruiting_questionnaire":
        org.recruiting_url = url
    elif url_type in ("camps_tryout",):
        org.camps_url = url
    elif url_type == "registration":
        org.registration_url = url
    elif url_type == "team_page":
        org.football_url = url
    else:
        org.website_url = url
    return org


def _path_only_contact(
    seed: dict[str, str],
    page_url: str,
    path_type: str,
) -> FootballContact:
    org_id = seed.get("organization_id", "")
    url_hash = hashlib.md5(page_url.encode()).hexdigest()[:10]
    contact = FootballContact(
        contact_id=f"rebuild-{org_id}-{url_hash}",
        organization_id=org_id,
        organization_name=seed.get("organization_name", ""),
        organization_type=seed.get("organization_type", "unknown"),
        football_type=seed.get("football_type", "unknown"),
        opportunity_level=seed.get("opportunity_level", "unknown"),
        country=seed.get("country", ""),
        state_province=seed.get("state_province", ""),
        city=seed.get("city", ""),
        title=f"Public {path_type.replace('_', ' ')} path",
        role_bucket="general_contact",
        source_url=page_url,
        source_domain=source_domain(page_url),
        source_official=True,
        contact_allowed=True,
        outreach_allowed=False,
        last_verified_at=utc_now_iso(),
        first_seen_at=utc_now_iso(),
        last_seen_at=utc_now_iso(),
        contact_path_type=path_type,
        verification_status="fallback_only",
        verification_notes="fallback · rebuild path-only contact from discovery metadata",
        notes=f"RC-7D rebuild · discovery_source={seed.get('discovery_source', '')}",
    )
    if "contact" in path_type or "form" in path_type or "questionnaire" in path_type:
        contact.contact_form_url = page_url
    elif "staff" in path_type or "coach" in path_type:
        contact.staff_profile_url = page_url
    else:
        contact.contact_form_url = page_url
    return contact


def resolve_rebuild_seed(
    seed: dict[str, str],
    *,
    delay: float = 0,
    render_js: bool = False,
    skip_fetch: bool = False,
) -> tuple[list[FootballContact], dict[str, str]]:
    url = seed.get("candidate_url", "").strip()
    url_type = seed.get("candidate_url_type", "unknown")
    org = _seed_to_org(seed)
    log_row = {
        "organization_id": seed.get("organization_id", ""),
        "organization_name": seed.get("organization_name", ""),
        "candidate_url": url,
        "candidate_url_type": url_type,
        "status": "pending",
        "http_status": "",
        "contacts_found": "0",
        "robots_allowed": seed.get("robots_allowed", ""),
        "message": "",
        "timestamp": utc_now_iso(),
    }

    if not url:
        log_row.update(status="skipped", message="missing_url")
        return [], log_row

    if skip_fetch:
        if url_type in CONTACT_RELEVANT_TYPES or classify_candidate_as_relevant(url):
            contact = _path_only_contact(seed, url, url_type)
            from .verification import verify_contact_row
            verify_contact_row(contact, org)
            log_row.update(status="ok", contacts_found="1", message="skip_fetch_path_only")
            return [contact], log_row
        log_row.update(status="skipped", message="skip_fetch_not_contact_relevant")
        return [], log_row

    if not robots_allowed(url):
        log_row.update(status="blocked", message="robots_disallowed")
        return [], log_row

    if render_js:
        log_row.update(status="blocked", message="js_render_not_available")
        return [], log_row

    fetch = fetch_url(url, delay=delay)
    if fetch.blocked:
        log_row.update(status="blocked", message=fetch.error)
        return [], log_row
    if not fetch.text:
        log_row.update(status="error", http_status=str(fetch.status_code), message=fetch.error or "empty")
        return [], log_row

    path_type = classify_contact_url(url, fetch.text)
    contacts, _opps = extract_contact_paths(fetch.text, url, org, path_hint=path_type)

    if not contacts and (url_type in CONTACT_RELEVANT_TYPES or path_type in CONTACT_RELEVANT_TYPES):
        contacts = [_path_only_contact(seed, url, path_type or url_type)]

    log_row.update(
        status="ok",
        http_status=str(fetch.status_code),
        contacts_found=str(len(contacts)),
        message=f"path_type={path_type}",
    )
    return contacts, log_row


def classify_candidate_as_relevant(url: str) -> bool:
    lower = url.lower()
    return any(k in lower for k in (
        "coach", "staff", "contact", "recruit", "questionnaire",
        "tryout", "camp", "register", "football-operations", "front-office",
    ))


def _latest_checkpoint_batch() -> int:
    if not OUTPUT_REBUILD_CHECKPOINTS_DIR.exists():
        return 0
    batches = []
    for path in OUTPUT_REBUILD_CHECKPOINTS_DIR.glob("contact_lake_rebuild_batch_*.csv"):
        try:
            batches.append(int(path.stem.rsplit("_", 1)[-1]))
        except ValueError:
            continue
    return max(batches) if batches else 0


def _write_checkpoint(batch_num: int) -> None:
    OUTPUT_REBUILD_CHECKPOINTS_DIR.mkdir(parents=True, exist_ok=True)
    if OUTPUT_REBUILD_WORKING.exists():
        shutil.copy2(
            OUTPUT_REBUILD_WORKING,
            OUTPUT_REBUILD_CHECKPOINTS_DIR / f"contact_lake_rebuild_batch_{batch_num}.csv",
        )
    if OUTPUT_REBUILD_LOG.exists():
        shutil.copy2(
            OUTPUT_REBUILD_LOG,
            OUTPUT_REBUILD_CHECKPOINTS_DIR / f"rebuild_log_batch_{batch_num}.csv",
        )


def rebuild_contact_lake_from_metadata(
    *,
    batch_size: int = 50,
    delay: float = 2,
    render_js: bool = False,
    skip_fetch: bool = False,
    resume: bool = True,
) -> dict[str, int | str | bool]:
    """Rebuild contact lake incrementally from discovery metadata seeds."""
    freeze_stats = freeze_rc7d_state()
    seed_stats = build_rebuild_seeds()
    seeds = read_csv(OUTPUT_REBUILD_SEEDS)
    seeds.sort(key=lambda s: int(s.get("crawl_priority", "99")))

    ensure_dirs()
    OUTPUT_REBUILD_CHECKPOINTS_DIR.mkdir(parents=True, exist_ok=True)

    if not resume:
        for cp in OUTPUT_REBUILD_CHECKPOINTS_DIR.glob("contact_lake_rebuild_batch_*.csv"):
            cp.unlink(missing_ok=True)
        for cp in OUTPUT_REBUILD_CHECKPOINTS_DIR.glob("rebuild_log_batch_*.csv"):
            cp.unlink(missing_ok=True)
        write_csv(OUTPUT_REBUILD_WORKING, [], CONTACT_FIELDNAMES)
        write_csv(OUTPUT_REBUILD_LOG, [], REBUILD_LOG_FIELDS)

    start_batch = _latest_checkpoint_batch() if resume else 0
    start_index = start_batch * batch_size if resume else 0

    if start_index > 0 and (
        OUTPUT_REBUILD_CHECKPOINTS_DIR / f"contact_lake_rebuild_batch_{start_batch}.csv"
    ).exists():
        shutil.copy2(
            OUTPUT_REBUILD_CHECKPOINTS_DIR / f"contact_lake_rebuild_batch_{start_batch}.csv",
            OUTPUT_REBUILD_WORKING,
        )
        log.info("Resuming from batch %d (index %d)", start_batch, start_index)

    if start_index == 0:
        write_csv(OUTPUT_REBUILD_WORKING, [], CONTACT_FIELDNAMES)
        write_csv(OUTPUT_REBUILD_LOG, [], REBUILD_LOG_FIELDS)

    total_contacts = count_working_rows()
    total_batches = (len(seeds) + batch_size - 1) // batch_size if seeds else 0
    batches_processed = start_batch

    for batch_start in range(start_index, len(seeds), batch_size):
        batch_num = batch_start // batch_size + 1
        batch_seeds = seeds[batch_start:batch_start + batch_size]
        batch_contacts: list[dict[str, str]] = []
        batch_logs: list[dict[str, str]] = []

        for seed in batch_seeds:
            contacts, log_row = resolve_rebuild_seed(
                seed, delay=delay, render_js=render_js, skip_fetch=skip_fetch,
            )
            log_row["batch_number"] = str(batch_num)
            batch_logs.append(log_row)
            batch_contacts.extend(c.to_row() for c in contacts)

        if batch_contacts:
            append_csv(OUTPUT_REBUILD_WORKING, batch_contacts, CONTACT_FIELDNAMES)
            total_contacts += len(batch_contacts)
        if batch_logs:
            append_csv(OUTPUT_REBUILD_LOG, batch_logs, REBUILD_LOG_FIELDS)

        _write_checkpoint(batch_num)
        batches_processed = batch_num
        log.info(
            "Rebuild batch %d/%d: seeds=%d new_contacts=%d total=%d",
            batch_num, total_batches, len(batch_seeds), len(batch_contacts), total_contacts,
        )

    return {
        **freeze_stats,
        **seed_stats,
        "batches_processed": batches_processed,
        "total_batches": total_batches,
        "working_contacts": total_contacts,
        "checkpoint_count": len(list(OUTPUT_REBUILD_CHECKPOINTS_DIR.glob("contact_lake_rebuild_batch_*.csv"))),
        "resumed": start_index > 0,
    }


def count_working_rows() -> int:
    from .output_protection import count_csv_rows
    return count_csv_rows(OUTPUT_REBUILD_WORKING)
