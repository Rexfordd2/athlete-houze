"""RC-7D Part 2: Build normalized rebuild seeds from discovery metadata."""

from __future__ import annotations

import re
from urllib.parse import urlparse

from .config import (
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_DISCOVERY_RUN_LOG,
    OUTPUT_ORGS,
    OUTPUT_REBUILD_SEEDS,
    OUTPUT_SITEMAP_CONTACT_CANDIDATES,
    OUTPUT_SOURCE_REGISTRY_EXPANDED,
    SOURCE_REGISTRY_PATH,
    ensure_dirs,
)
from .csv_io import read_csv, write_csv
from .http_client import robots_allowed, source_domain

REBUILD_SEED_FIELDS = [
    "organization_id", "organization_name", "organization_type", "football_type",
    "opportunity_level", "country", "state_province", "city",
    "candidate_url", "candidate_url_type", "source_url", "source_domain",
    "discovery_source", "crawl_priority", "requires_render_js", "robots_allowed", "notes",
]

URL_TYPE_PRIORITY = {
    "football_staff": 1,
    "contact_page": 2,
    "recruiting_questionnaire": 3,
    "camps_tryout": 4,
    "registration": 5,
    "team_page": 5,
    "staff_directory": 6,
    "league_directory": 7,
    "federation_contact": 8,
    "sitemap_candidate": 9,
    "discovered_url": 10,
    "unknown": 11,
}


def classify_candidate_url_type(url: str) -> str:
    lower = url.lower()
    if any(k in lower for k in ("coaches-roster", "coaching-staff", "/coaches", "football/coaches")):
        return "football_staff"
    if any(k in lower for k in ("staff-directory", "front-office", "/staff")):
        return "staff_directory"
    if "contact" in lower:
        return "contact_page"
    if any(k in lower for k in ("recruit", "questionnaire", "prospect")):
        return "recruiting_questionnaire"
    if any(k in lower for k in ("camp", "tryout", "combine")):
        return "camps_tryout"
    if any(k in lower for k in ("register", "registration")):
        return "registration"
    if "/teams" in lower or "league" in lower:
        return "league_directory"
    if "/team/" in lower:
        return "team_page"
    if any(k in lower for k in ("federation", "member-federation")):
        return "federation_contact"
    return "unknown"


def _slug_id(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug[:60] or "unknown-org"


def _load_org_index() -> dict[str, dict[str, str]]:
    index: dict[str, dict[str, str]] = {}
    for path in (OUTPUT_ORGS, OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS):
        for row in read_csv(path):
            oid = row.get("organization_id", "").strip()
            if oid:
                index[oid] = row
            name = row.get("organization_name", "").strip().lower()
            if name:
                index.setdefault(f"name:{name}", row)
    return index


def _org_fields(org_id: str, org_name: str, org_index: dict[str, dict[str, str]]) -> dict[str, str]:
    row = org_index.get(org_id) or org_index.get(f"name:{org_name.lower()}", {})
    return {
        "organization_id": org_id or row.get("organization_id", _slug_id(org_name)),
        "organization_name": org_name or row.get("organization_name", ""),
        "organization_type": row.get("organization_type", "unknown"),
        "football_type": row.get("football_type", "unknown"),
        "opportunity_level": row.get("opportunity_level", "unknown"),
        "country": row.get("country", ""),
        "state_province": row.get("state_province", ""),
        "city": row.get("city", ""),
        "source_url": row.get("source_url", "") or row.get("website_url", ""),
    }


def _make_seed(
    *,
    org_id: str,
    org_name: str,
    candidate_url: str,
    discovery_source: str,
    org_index: dict[str, dict[str, str]],
    url_type: str = "",
    notes: str = "",
) -> dict[str, str]:
    if not candidate_url or not candidate_url.startswith("http"):
        return {}
    fields = _org_fields(org_id, org_name, org_index)
    candidate_type = url_type or classify_candidate_url_type(candidate_url)
    priority = URL_TYPE_PRIORITY.get(candidate_type, 99)
    domain = source_domain(candidate_url)
    return {
        **fields,
        "candidate_url": candidate_url,
        "candidate_url_type": candidate_type,
        "source_domain": domain,
        "discovery_source": discovery_source,
        "crawl_priority": str(priority),
        "requires_render_js": "false",
        "robots_allowed": "true" if robots_allowed(candidate_url) else "false",
        "notes": notes,
    }


def build_rebuild_seeds() -> dict[str, int]:
    """Normalize discovery metadata into rebuild_contact_resolution_seeds.csv."""
    ensure_dirs()
    org_index = _load_org_index()
    seeds: list[dict[str, str]] = []
    seen: set[str] = set()

    def add(seed: dict[str, str]) -> None:
        if not seed:
            return
        key = f"{seed['organization_id']}|{seed['candidate_url'].lower().rstrip('/')}"
        if key in seen:
            return
        seen.add(key)
        seeds.append(seed)

    for row in read_csv(OUTPUT_SITEMAP_CONTACT_CANDIDATES):
        url = row.get("candidate_url", "").strip()
        org_id = row.get("organization_id", "").strip()
        org_name = row.get("organization_name", "").strip()
        url_type = classify_candidate_url_type(url)
        add(_make_seed(
            org_id=org_id,
            org_name=org_name,
            candidate_url=url,
            discovery_source="sitemap_contact_candidates",
            org_index=org_index,
            url_type="sitemap_candidate" if url_type == "unknown" else url_type,
            notes=f"sitemap:{row.get('discovery_method', '')}",
        ))

    for row in read_csv(OUTPUT_DISCOVERY_RUN_LOG):
        url = row.get("discovered_url", "").strip()
        org_id = row.get("parent_org_id", "").strip() or _slug_id(row.get("organization_name", "discovered"))
        org_name = row.get("organization_name", "").strip()
        if row.get("status") != "ok":
            continue
        url_type = classify_candidate_url_type(url)
        add(_make_seed(
            org_id=org_id,
            org_name=org_name,
            candidate_url=url,
            discovery_source="discovery_run_log",
            org_index=org_index,
            url_type="discovered_url" if url_type == "unknown" else url_type,
            notes=f"depth={row.get('depth', '')}",
        ))

    for path, source in (
        (OUTPUT_SOURCE_REGISTRY_EXPANDED, "source_registry_expanded"),
        (SOURCE_REGISTRY_PATH, "source_registry"),
    ):
        for row in read_csv(path):
            for url_field in ("directory_url", "base_url"):
                url = row.get(url_field, "").strip()
                org_id = row.get("source_id", row.get("organization_id", "")).strip()
                org_name = row.get("source_name", row.get("organization_name", "")).strip()
                add(_make_seed(
                    org_id=org_id,
                    org_name=org_name,
                    candidate_url=url,
                    discovery_source=source,
                    org_index=org_index,
                    notes=row.get("notes", ""),
                ))

    for row in read_csv(OUTPUT_ORGS):
        org_id = row.get("organization_id", "").strip()
        org_name = row.get("organization_name", "").strip()
        for url_field in (
            "staff_url", "contact_url", "football_url", "recruiting_url",
            "tryout_url", "registration_url", "camps_url", "website_url", "source_url",
        ):
            url = row.get(url_field, "").strip()
            if url:
                add(_make_seed(
                    org_id=org_id,
                    org_name=org_name,
                    candidate_url=url,
                    discovery_source="discovered_organizations",
                    org_index=org_index,
                    notes=f"known_{url_field}",
                ))

    seeds.sort(key=lambda s: (int(s.get("crawl_priority", "99")), s.get("organization_name", "")))
    write_csv(OUTPUT_REBUILD_SEEDS, seeds, REBUILD_SEED_FIELDS)

    return {
        "sitemap_rows": len(read_csv(OUTPUT_SITEMAP_CONTACT_CANDIDATES)),
        "discovery_log_rows": len(read_csv(OUTPUT_DISCOVERY_RUN_LOG)),
        "normalized_seeds": len(seeds),
        "seed_path": str(OUTPUT_REBUILD_SEEDS),
    }
