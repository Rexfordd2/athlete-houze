"""RC-8: Hydrate organization registry from Complete Contact Lake contacts."""

from __future__ import annotations

import hashlib
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from .adapters._helpers import slug_id
from .config import (
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED,
    OUTPUT_ORGANIZATION_HYDRATION_REPORT,
    OUTPUT_ORGS,
    OUTPUT_RC8_STARTING_STATE,
    ensure_dirs,
)
from .csv_io import ORG_FIELDNAMES, read_csv, write_csv
from .types import FootballOrganization, row_to_org, utc_now_iso

HYDRATED_ORG_FIELDNAMES = list(ORG_FIELDNAMES) + ["hydration_method"]

URL_FIELDS = (
    "website_url", "football_url", "staff_url", "contact_url",
    "tryout_url", "registration_url", "recruiting_url", "camps_url", "source_url",
)

RICHNESS_FIELDS = (
    "organization_name", "organization_type", "football_type", "opportunity_level",
    "country", "state_province", "city", *URL_FIELDS,
    "confidence", "last_verified_at", "governing_body", "league_name", "conference",
)


def _normalize_domain(raw: str) -> str:
    if not raw:
        return ""
    domain = raw.strip().lower()
    if "://" in domain:
        domain = urlparse(domain).netloc or domain
    return domain.removeprefix("www.")


def _stable_org_id(name: str, domain: str) -> str:
    norm_name = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:40]
    norm_domain = re.sub(r"[^a-z0-9]+", "-", domain.lower()).strip("-")[:30]
    if norm_name and norm_domain:
        digest = hashlib.sha1(f"{norm_name}|{norm_domain}".encode()).hexdigest()[:10]
        return f"lake-{norm_name[:24]}-{digest}"
    if norm_name:
        return slug_id("lake", norm_name)
    if norm_domain:
        return slug_id("lake", norm_domain)
    return slug_id("lake", "unknown-org")


def _field_richness(value: str) -> int:
    v = (value or "").strip()
    if not v or v.lower() in ("unknown", "false", "0"):
        return 0
    return len(v)


def _pick_richer(existing: str, incoming: str) -> str:
    if _field_richness(incoming) > _field_richness(existing):
        return incoming
    return existing or incoming


def _infer_org_type(level: str, name: str) -> str:
    level = (level or "").lower()
    name_l = (name or "").lower()
    if level.startswith("college") or level in ("naia", "juco", "cccaa"):
        return "college"
    if level == "high_school" or "high school" in name_l:
        return "high_school"
    if level.startswith("international") or "federation" in name_l:
        return "federation"
    if level in ("NFL", "CFL", "UFL", "pro", "semi_pro"):
        return "league"
    if "league" in name_l:
        return "league"
    if "club" in name_l:
        return "club"
    return "unknown"


def _infer_org_from_contacts(org_id: str, rows: list[dict[str, str]]) -> dict[str, str]:
    names = Counter(r.get("organization_name", "").strip() for r in rows if r.get("organization_name"))
    types = Counter(r.get("organization_type", "") for r in rows if r.get("organization_type"))
    ftypes = Counter(r.get("football_type", "") for r in rows if r.get("football_type"))
    levels = Counter(r.get("opportunity_level", "") for r in rows if r.get("opportunity_level"))
    countries = Counter(r.get("country", "") for r in rows if r.get("country"))
    states = Counter(r.get("state_province", "") for r in rows if r.get("state_province"))
    cities = Counter(r.get("city", "") for r in rows if r.get("city"))
    domains = Counter(r.get("source_domain", "") for r in rows if r.get("source_domain"))
    confidences = [int(r.get("confidence") or 0) for r in rows if (r.get("confidence") or "").isdigit()]

    org_name = names.most_common(1)[0][0] if names else org_id
    level = levels.most_common(1)[0][0] if levels else "unknown"
    domain = domains.most_common(1)[0][0] if domains else ""

    def _best_url(field_on_contact: str) -> str:
        urls = [r.get(field_on_contact, "").strip() for r in rows if r.get(field_on_contact)]
        if not urls:
            return ""
        return Counter(urls).most_common(1)[0][0]

    source_urls = [r.get("source_url", "").strip() for r in rows if r.get("source_url")]
    source_url = Counter(source_urls).most_common(1)[0][0] if source_urls else ""
    staff_url = _best_url("staff_profile_url") or _best_url("source_url")
    form_url = _best_url("contact_form_url")

    org_type = types.most_common(1)[0][0] if types and types.most_common(1)[0][0] != "unknown" else _infer_org_type(level, org_name)
    football_type = ftypes.most_common(1)[0][0] if ftypes else "unknown"

    website_url = ""
    if domain:
        website_url = f"https://{domain}"
    elif source_url:
        parsed = urlparse(source_url)
        if parsed.netloc:
            website_url = f"{parsed.scheme or 'https'}://{parsed.netloc}"

    row = {k: "" for k in HYDRATED_ORG_FIELDNAMES}
    row.update({
        "organization_id": org_id,
        "organization_name": org_name,
        "organization_type": org_type,
        "football_type": football_type,
        "opportunity_level": level,
        "country": countries.most_common(1)[0][0] if countries else "",
        "state_province": states.most_common(1)[0][0] if states else "",
        "city": cities.most_common(1)[0][0] if cities else "",
        "website_url": website_url,
        "football_url": source_url if "football" in source_url.lower() else "",
        "staff_url": staff_url,
        "contact_url": form_url or staff_url,
        "source_url": source_url,
        "source_type": "contact_lake",
        "source_official": "true" if any(r.get("source_official", "").lower() == "true" for r in rows) else "false",
        "discovery_method": "contact_lake_inferred",
        "confidence": str(max(confidences) if confidences else 0),
        "last_verified_at": max((r.get("last_verified_at", "") for r in rows), default=utc_now_iso()),
        "notes": f"Hydrated from {len(rows)} contact lake row(s)",
        "hydration_method": "contact_lake_inferred",
    })
    return row


def _merge_org_rows(existing: dict[str, str], inferred: dict[str, str]) -> dict[str, str]:
    merged = dict(existing)
    for field in RICHNESS_FIELDS:
        if field == "source_domain":
            continue
        merged[field] = _pick_richer(existing.get(field, ""), inferred.get(field, ""))

    existing_method = existing.get("hydration_method", "original_registry")
    if existing_method == "original_registry":
        merged["hydration_method"] = "merged"
    elif not existing_method:
        merged["hydration_method"] = inferred.get("hydration_method", "merged")

    if not merged.get("organization_id"):
        merged["organization_id"] = inferred.get("organization_id", "")
    if not merged.get("last_verified_at"):
        merged["last_verified_at"] = inferred.get("last_verified_at", utc_now_iso())

    needs_review = (
        merged.get("organization_name", "").lower() in ("", "unknown")
        or merged.get("opportunity_level", "").lower() == "unknown"
        or not merged.get("source_url")
    )
    if needs_review:
        merged["hydration_method"] = "needs_review"
        merged["manual_review_status"] = merged.get("manual_review_status") or "hydration_needs_review"
    return merged


def _group_contacts_by_org(contacts: list[dict[str, str]]) -> dict[str, list[dict[str, str]]]:
    grouped: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in contacts:
        org_id = (row.get("organization_id") or "").strip()
        name = (row.get("organization_name") or "").strip()
        domain = _normalize_domain(row.get("source_domain", "") or row.get("source_url", ""))
        if not org_id:
            org_id = _stable_org_id(name or domain or "unknown", domain)
            row = dict(row)
            row["organization_id"] = org_id
        grouped[org_id].append(row)
    return grouped


def hydrate_organizations_from_contact_lake(
    input_csv: Optional[Path] = None,
    *,
    registry_csv: Optional[Path] = None,
) -> dict[str, int | str]:
    """Build/update organization registry from contact lake rows."""
    ensure_dirs()
    lake_path = input_csv or OUTPUT_CONTACT_LAKE_ALL_CONTACTS
    contacts = read_csv(lake_path)
    if not contacts:
        return {"error": "no contacts", "contacts": 0}

    registry_path = registry_csv or (
        OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS if OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS.exists() else OUTPUT_ORGS
    )
    existing_rows = read_csv(registry_path)
    existing_by_id = {r.get("organization_id", ""): dict(r) for r in existing_rows if r.get("organization_id")}
    for row in existing_rows:
        row.setdefault("hydration_method", "original_registry")

    grouped = _group_contacts_by_org(contacts)
    hydrated: list[dict[str, str]] = []
    original_preserved = 0
    inferred_added = 0
    merged_count = 0
    needs_review = 0

    for org_id, org_contacts in sorted(grouped.items()):
        inferred = _infer_org_from_contacts(org_id, org_contacts)
        if org_id in existing_by_id:
            merged = _merge_org_rows(existing_by_id[org_id], inferred)
            original_preserved += 1
            if merged.get("hydration_method") == "merged":
                merged_count += 1
        else:
            merged = inferred
            inferred_added += 1
        if merged.get("hydration_method") == "needs_review":
            needs_review += 1
        hydrated.append(merged)

    # Preserve registry orgs with no contacts yet
    contact_org_ids = set(grouped.keys())
    for org_id, row in existing_by_id.items():
        if org_id not in contact_org_ids:
            orphan = dict(row)
            orphan.setdefault("hydration_method", "original_registry")
            hydrated.append(orphan)

    hydrated.sort(key=lambda r: (r.get("organization_name", "").lower(), r.get("organization_id", "")))

    write_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS, hydrated, HYDRATED_ORG_FIELDNAMES)
    write_csv(OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED, hydrated, HYDRATED_ORG_FIELDNAMES)

    report_lines = [
        "# Organization Hydration Report (RC-8)",
        "",
        f"Generated: {utc_now_iso()}",
        "",
        f"- Contact lake rows read: **{len(contacts)}**",
        f"- Unique organization IDs in contacts: **{len(grouped)}**",
        f"- Previous registry rows: **{len(existing_rows)}**",
        f"- Hydrated organization rows: **{len(hydrated)}**",
        f"- Original registry rows preserved/merged: **{original_preserved}**",
        f"- Inferred rows added: **{inferred_added}**",
        f"- Merged rows: **{merged_count}**",
        f"- Rows needing review: **{needs_review}**",
        "",
        "## Outputs",
        "",
        f"- `{OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS.name}`",
        f"- `{OUTPUT_CONTACT_LAKE_ORGANIZATIONS_HYDRATED.name}`",
        "",
        "> Existing richer registry fields are preserved. Contact-derived rows never downgrade verified data.",
        "",
    ]
    OUTPUT_ORGANIZATION_HYDRATION_REPORT.write_text("\n".join(report_lines), encoding="utf-8")

    return {
        "contacts": len(contacts),
        "unique_org_ids": len(grouped),
        "previous_registry": len(existing_rows),
        "hydrated_rows": len(hydrated),
        "original_preserved": original_preserved,
        "inferred_added": inferred_added,
        "merged": merged_count,
        "needs_review": needs_review,
    }


def orgs_from_hydrated_csv(path: Optional[Path] = None) -> list[FootballOrganization]:
    """Load hydrated organizations as typed records."""
    p = path or OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS
    return [row_to_org(r) for r in read_csv(p)]


def write_rc8_starting_state() -> dict[str, int | str]:
    """Capture RC-8 baseline metrics before hydration/expansion changes."""
    from .config import (
        OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
        OUTPUT_ATHLETE_BEST_25_TARGETS,
        OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS,
        OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS,
        OUTPUT_CONTACT_LAKE_DEDUPED,
    )
    from .output_protection import count_csv_rows, latest_backup_path

    ensure_dirs()
    contacts = read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)
    org_ids = {r.get("organization_id", "").strip() for r in contacts if r.get("organization_id")}
    deduped = count_csv_rows(OUTPUT_CONTACT_LAKE_DEDUPED) if OUTPUT_CONTACT_LAKE_DEDUPED.exists() else len(contacts)
    backup = latest_backup_path()

    stats: dict[str, int | str] = {
        "contact_lake_rows": len(contacts),
        "deduped_rows": deduped,
        "unique_org_ids": len(org_ids),
        "organization_csv_rows": count_csv_rows(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS),
        "best_contact_path_rows": count_csv_rows(OUTPUT_ATHLETE_READY_BEST_CONTACT_PATHS),
        "athlete_ready_contacts": count_csv_rows(OUTPUT_ATHLETE_READY_VERIFIED_CONTACTS),
        "best_25_targets": count_csv_rows(OUTPUT_ATHLETE_BEST_25_TARGETS),
        "additional_targets": count_csv_rows(OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS),
        "latest_backup_path": backup,
    }

    lines = [
        "# RC-8 Starting State",
        "",
        f"Generated: {utc_now_iso()}",
        "",
        f"- Contact lake rows: **{stats['contact_lake_rows']}**",
        f"- Deduped rows: **{stats['deduped_rows']}**",
        f"- Unique org IDs in contact lake: **{stats['unique_org_ids']}**",
        f"- Organization CSV rows: **{stats['organization_csv_rows']}**",
        f"- Best contact path rows: **{stats['best_contact_path_rows']}**",
        f"- Athlete-ready contacts: **{stats['athlete_ready_contacts']}**",
        f"- Best 25 target count: **{stats['best_25_targets']}**",
        f"- Additional target count: **{stats['additional_targets']}**",
        f"- Latest backup path: `{stats['latest_backup_path']}`",
        "",
    ]
    OUTPUT_RC8_STARTING_STATE.write_text("\n".join(lines), encoding="utf-8")
    return stats
