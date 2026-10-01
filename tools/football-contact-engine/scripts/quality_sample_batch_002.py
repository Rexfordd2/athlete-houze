"""Quality sample review for Batch 002 — no page bodies stored."""

from __future__ import annotations

import csv
import random
import sys
from collections import Counter
from pathlib import Path

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.csv_io import read_csv  # noqa: E402
from src.config import PROGRAM_REGISTRY_DIR  # noqa: E402
from src.program_registry.athletics_host_discovery import (  # noqa: E402
    looks_like_generic_athletics_homepage,
)
from src.program_registry.contact_path_enrichment import (  # noqa: E402
    _page_title,
    _session,
    classify_questionnaire_page,
    classify_staff_page,
    fetch_html,
    is_soft_404,
)

CANONICAL = PROGRAM_REGISTRY_DIR / "canonical"
WORK = TOOL_ROOT / "outputs" / "contact_enrichment_batch_002"


def main() -> int:
    batch = read_csv(CANONICAL / "football_contact_enrichment_batch_002.csv")
    soft = read_csv(CANONICAL / "football_contact_soft404_rejections.csv")
    sess = _session()
    findings: list[str] = []
    demote: list[dict[str, str]] = []

    def check_url(url: str, kind: str) -> tuple[bool, str]:
        if not url:
            return False, "missing_url"
        ok, final, html, status = fetch_html(sess, url, delay=0.2, timeout=12, retries=1)
        title = _page_title(html)
        if not ok or is_soft_404(final, html, status if status else 200):
            return False, f"soft404_or_dead:{title[:60]}"
        if kind == "questionnaire":
            good, reason = classify_questionnaire_page(title, html, final)
            return good, reason
        if kind == "staff":
            if looks_like_generic_athletics_homepage(final, html, title):
                return False, "athletics_homepage"
            good, reason = classify_staff_page(title, html, final)
            return good, reason
        return True, title[:80]

    # Every questionnaire
    qs = [r for r in batch if (r.get("official_questionnaire_url") or "").strip()]
    findings.append(f"questionnaires_to_review={len(qs)}")
    for r in qs:
        ok, reason = check_url(r["official_questionnaire_url"], "questionnaire")
        findings.append(
            f"Q|{r['canonical_level']}|{r['canonical_institution_name'][:40]}|ok={ok}|{reason}|{r['official_questionnaire_url']}"
        )
        if not ok:
            demote.append({**r, "demote_reason": reason, "demote_kind": "questionnaire"})

    # Every recruiting contact
    contacts = [r for r in batch if (r.get("approved_public_recruiting_email") or "").strip()]
    findings.append(f"recruiting_contacts={len(contacts)}")
    for r in contacts:
        findings.append(
            f"C|{r['canonical_institution_name'][:40]}|{r.get('approved_public_recruiting_email')}|{r.get('approved_contact_role')}"
        )

    # CCCAA / JUCO / NAIA upgrades to ready
    for tier in ("cccaa", "juco", "naia"):
        ready = [
            r
            for r in batch
            if r.get("canonical_level") == tier
            and r.get("contact_readiness")
            in {
                "verified_staff_directory",
                "verified_recruiting_questionnaire",
                "verified_recruiting_contact",
            }
        ]
        findings.append(f"{tier}_ready={len(ready)}")
        for r in ready:
            url = r.get("official_staff_directory_url") or r.get("official_questionnaire_url") or ""
            kind = "staff" if r.get("official_staff_directory_url") else "questionnaire"
            ok, reason = check_url(url, kind)
            findings.append(
                f"UP|{tier}|{r['canonical_institution_name'][:40]}|ok={ok}|{reason}|{url}"
            )
            if not ok:
                demote.append({**r, "demote_reason": reason, "demote_kind": kind})

    # Manual review rows
    manual = read_csv(CANONICAL / "football_contact_enrichment_batch_002_manual_review.csv")
    findings.append(f"manual_review_rows={len(manual)}")

    # NCAA staff sample
    ncaa = [
        r
        for r in batch
        if r.get("canonical_level", "").startswith("college_")
        and (r.get("official_staff_directory_url") or "").strip()
    ]
    random.seed(42)
    sample = ncaa if len(ncaa) <= 12 else random.sample(ncaa, 12)
    findings.append(f"ncaa_staff_sample={len(sample)}")
    for r in sample:
        ok, reason = check_url(r["official_staff_directory_url"], "staff")
        findings.append(
            f"NCAA|{r['canonical_level']}|{r['canonical_institution_name'][:40]}|ok={ok}|{reason}"
        )
        if not ok:
            demote.append({**r, "demote_reason": reason, "demote_kind": "staff"})

    # Soft-404 sample
    soft_sample = soft[:20] if len(soft) >= 20 else soft
    findings.append(f"soft404_sample={len(soft_sample)} total_soft_rows={len(soft)}")
    for r in soft_sample:
        findings.append(
            f"S404|{r.get('requested_kind')}|{r.get('rejection_reason')}|{(r.get('candidate_url') or '')[:70]}"
        )

    out = WORK / "batch_002_quality_sample.txt"
    WORK.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(findings) + "\n", encoding="utf-8")
    print(f"wrote {out} lines={len(findings)} demote_candidates={len(demote)}")
    if demote:
        fields = [
            "program_id",
            "canonical_institution_name",
            "canonical_level",
            "contact_readiness",
            "demote_kind",
            "demote_reason",
            "official_staff_directory_url",
            "official_questionnaire_url",
        ]
        with (WORK / "batch_002_quality_demote_candidates.csv").open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
            w.writeheader()
            for row in demote:
                w.writerow(row)
        print("demote_candidates written")
        for d in demote:
            print("DEMOTE", d.get("program_id"), d.get("canonical_institution_name"), d.get("demote_reason"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
