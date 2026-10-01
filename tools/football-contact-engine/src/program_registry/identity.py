"""Stable program identity, name normalization, and deduplication."""

from __future__ import annotations

import re
import unicodedata
from urllib.parse import urlparse

from .model import FootballProgram

_ABBREV = {
    "univ": "university",
    "u": "university",
    "coll": "college",
    "intl": "international",
    "tech": "technological",
    "inst": "institute",
    "cc": "community college",
}


def strip_diacritics(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text or "")
    return "".join(ch for ch in normalized if not unicodedata.combining(ch))


def normalize_institution_name(name: str) -> str:
    text = strip_diacritics(name or "").lower()
    text = text.replace("&", " and ")
    text = re.sub(r"[`'’]", "", text)
    text = text.replace("-", " ")
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    # Drop trailing parenthetical location hints used by stats sites.
    text = re.sub(r"\s+\([a-z]{2,}\)$", "", text)
    tokens = []
    for tok in text.split():
        tokens.append(_ABBREV.get(tok, tok))
    text = " ".join(tokens)
    text = re.sub(r"^the\s+", "", text)
    # Normalize "university of x" vs "x university" lightly for matching only.
    return text.strip()


def normalize_domain(url_or_host: str) -> str:
    raw = (url_or_host or "").strip()
    if not raw:
        return ""
    if "://" not in raw:
        raw = "https://" + raw
    host = urlparse(raw).netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    return host


def make_program_id(
    *,
    governing_body: str,
    governing_body_id: str = "",
    domain: str = "",
    canonical_name: str = "",
    canonical_level: str = "",
    state_province: str = "",
) -> str:
    """Prefer official ID, then domain+body, then normalized name fallback."""
    body = re.sub(r"[^a-z0-9]+", "", (governing_body or "unknown").lower())
    if governing_body_id:
        return f"prog-{body}-{governing_body_id}"
    host = normalize_domain(domain)
    if host:
        host_slug = re.sub(r"[^a-z0-9]+", "-", host).strip("-")
        return f"prog-{body}-{host_slug}"
    name_slug = re.sub(r"[^a-z0-9]+", "-", normalize_institution_name(canonical_name)).strip("-")[:48]
    level = re.sub(r"[^a-z0-9]+", "", (canonical_level or "unknown").lower())
    state = re.sub(r"[^a-z0-9]+", "", (state_province or "").lower())
    parts = [p for p in (body, level, state, name_slug) if p]
    return "prog-" + "-".join(parts)


def identity_key(program: FootballProgram) -> str:
    """Dedup key — campus-aware, not nickname-aware."""
    if program.governing_body_id:
        return f"gbid:{program.governing_body}:{program.governing_body_id}"
    domain = normalize_domain(program.institution_url or program.athletics_url)
    if domain:
        return f"domain:{program.governing_body}:{domain}:{program.canonical_level}"
    return (
        f"name:{program.governing_body}:{program.canonical_level}:"
        f"{normalize_institution_name(program.canonical_institution_name)}:"
        f"{(program.state_province or '').upper()}"
    )


def dedupe_programs(programs: list[FootballProgram]) -> tuple[list[FootballProgram], list[dict[str, str]]]:
    """Keep one record per identity; prefer richer URL/contact readiness."""
    readiness_rank = {
        "verified_recruiting_contact": 70,
        "verified_staff_directory": 60,
        "verified_recruiting_questionnaire": 55,
        "verified_football_page": 50,
        "verified_athletics_page": 40,
        "needs_contact_enrichment": 20,
        "needs_manual_review": 10,
        "do_not_use": 0,
    }
    status_rank = {
        "active": 50,
        "provisional": 40,
        "reclassifying": 35,
        "announced_future": 20,
        "suspended": 10,
        "discontinued": 5,
        "defunct": 1,
        "unresolved": 0,
    }

    chosen: dict[str, FootballProgram] = {}
    removed: list[dict[str, str]] = []

    def richness(p: FootballProgram) -> tuple[int, int, int, int]:
        urls = sum(
            1
            for u in (
                p.institution_url,
                p.athletics_url,
                p.football_program_url,
                p.football_staff_url,
            )
            if u
        )
        return (
            status_rank.get(p.program_status, 0),
            readiness_rank.get(p.contact_readiness, 0),
            urls,
            1 if p.governing_body_id else 0,
        )

    for program in programs:
        key = identity_key(program)
        existing = chosen.get(key)
        if existing is None:
            chosen[key] = program
            continue
        if richness(program) > richness(existing):
            removed.append({
                "kept_program_id": program.program_id,
                "removed_program_id": existing.program_id,
                "identity_key": key,
                "reason": "replaced_by_richer_record",
            })
            chosen[key] = program
        else:
            removed.append({
                "kept_program_id": existing.program_id,
                "removed_program_id": program.program_id,
                "identity_key": key,
                "reason": "duplicate_discarded",
            })

    return list(chosen.values()), removed
