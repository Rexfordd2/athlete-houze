"""Audit rejected questionnaires + sample new-ready Batch 002 paths (redacted)."""

from __future__ import annotations

import json
import random
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlparse

TOOL_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOL_ROOT))

from src.config import PROGRAM_REGISTRY_DIR  # noqa: E402
from src.csv_io import read_csv  # noqa: E402
from src.program_registry.athletics_host_discovery import (  # noqa: E402
    looks_like_generic_athletics_homepage,
)
from src.program_registry.contact_path_enrichment import (  # noqa: E402
    _page_title,
    _session,
    classify_questionnaire_page,
    classify_staff_page,
    fetch_html,
    is_malformed_path_join,
    is_root_redirect,
    is_soft_404,
)
from src.program_registry.eligibility import is_draft_eligible, is_outreach_ready  # noqa: E402
from src.program_registry.model import FootballProgram  # noqa: E402

CANONICAL = PROGRAM_REGISTRY_DIR / "canonical"
OUT = TOOL_ROOT / "outputs" / "contact_enrichment_batch_002_review"
READY = {
    "verified_recruiting_contact",
    "verified_recruiting_questionnaire",
    "verified_staff_directory",
}


def redact_url(url: str) -> str:
    if not url:
        return ""
    p = urlparse(url)
    path = p.path or ""
    # Keep host + coarse path shape only
    return f"{p.scheme}://{p.netloc}{path[:80]}"


def check_path(sess, url: str, kind: str) -> dict:
    if not url:
        return {"ok": False, "reason": "missing"}
    ok, final, html, status = fetch_html(sess, url, delay=0.2, timeout=12, retries=1)
    title = _page_title(html)
    result = {
        "requested": redact_url(url),
        "final": redact_url(final),
        "status": status,
        "ok_fetch": ok,
        "title": (title or "")[:90],
        "soft404": is_soft_404(final, html, status if status else 200),
        "root_redirect": is_root_redirect(url, final),
        "generic_home": looks_like_generic_athletics_homepage(final, html, title),
        "malformed": is_malformed_path_join(url) or is_malformed_path_join(final),
    }
    if kind == "questionnaire":
        good, reason = classify_questionnaire_page(title, html, final or url)
        result["classify_ok"] = good
        result["classify_reason"] = reason
    elif kind == "staff":
        good, reason = classify_staff_page(title, html, final or url)
        result["classify_ok"] = good
        result["classify_reason"] = reason
    else:
        result["classify_ok"] = ok and not result["soft404"]
        result["classify_reason"] = "page_check"
    result["accept"] = bool(result.get("classify_ok")) and not result["soft404"] and not result["malformed"]
    return result


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    recon = json.loads((OUT / "readiness_reconciliation.json").read_text(encoding="utf-8"))
    demotions = recon["demotion_details"]
    batch = read_csv(CANONICAL / "football_contact_enrichment_batch_002.csv")
    active = [FootballProgram.from_row(r) for r in read_csv(CANONICAL / "active_football_programs.csv")]
    by_id = {p.program_id: p for p in active}
    soft = read_csv(CANONICAL / "football_contact_soft404_rejections.csv")
    sess = _session()

    # --- Phase 3: five rejected ---
    rejected_audit = []
    for d in demotions:
        pid = d["program_id"]
        p = by_id[pid]
        # Reconstruct original malformed URL from notes if possible
        notes = p.notes or ""
        # Check current URLs are clean
        rejected_audit.append({
            "program_id": pid,
            "name": p.canonical_institution_name,
            "tier": p.canonical_level,
            "baseline_was_ready": pid in set(recon["ready_before_batch_002"]),
            "scrub_before": d.get("before"),
            "scrub_after": d.get("after"),
            "final_readiness": p.contact_readiness,
            "final_draft_eligible": is_draft_eligible(p),
            "final_outreach_ready": is_outreach_ready(p),
            "questionnaire_remaining": bool(p.recruiting_questionnaire_url),
            "staff_url": bool(p.football_staff_url),
            "malformed_in_notes": "malformed" in notes.lower() or "batch_002_malformed" in notes,
            "live_questionnaire_check": (
                check_path(sess, p.recruiting_questionnaire_url, "questionnaire")
                if p.recruiting_questionnaire_url
                else {"ok": True, "reason": "cleared"}
            ),
        })

    # Confirm rejected IDs absent from any verified questionnaire field in batch CSV
    for row in batch:
        if row["program_id"] in {d["program_id"] for d in demotions}:
            assert (row.get("official_questionnaire_url") or "") == ""
            assert row.get("contact_readiness") not in READY or row.get("official_staff_directory_url")

    # --- Phase 4: all 57 new ready ---
    new_ready_ids = set(recon["valid_new_batch_002_ready"])
    findings = {
        "reviewed": 0,
        "correct_tier": 0,
        "has_official_host": 0,
        "valid_staff": 0,
        "valid_questionnaire": 0,
        "soft404_accepted": 0,
        "root_accepted": 0,
        "generic_accepted": 0,
        "malformed_accepted": 0,
        "missing_timestamp": 0,
        "missing_recheck": 0,
        "failures": [],
    }
    per_record = []
    for pid in sorted(new_ready_ids):
        p = by_id[pid]
        findings["reviewed"] += 1
        if p.canonical_level:
            findings["correct_tier"] += 1
        if p.athletics_url or p.football_staff_url or p.recruiting_questionnaire_url:
            findings["has_official_host"] += 1
        if not p.program_last_verified_at and not p.source_last_checked_at:
            findings["missing_timestamp"] += 1
        # recheck from batch row
        brow = next((r for r in batch if r["program_id"] == pid), {})
        if not (brow.get("recheck_date") or "").strip():
            findings["missing_recheck"] += 1

        kind = "questionnaire" if p.recruiting_questionnaire_url else "staff"
        url = p.recruiting_questionnaire_url or p.football_staff_url
        check = check_path(sess, url, kind)
        if kind == "staff" and check.get("accept"):
            findings["valid_staff"] += 1
        if kind == "questionnaire" and check.get("accept"):
            findings["valid_questionnaire"] += 1
        if check.get("soft404") and check.get("accept"):
            findings["soft404_accepted"] += 1
        if check.get("root_redirect") and check.get("accept"):
            findings["root_accepted"] += 1
        if check.get("generic_home") and check.get("accept"):
            findings["generic_accepted"] += 1
        if check.get("malformed"):
            findings["malformed_accepted"] += 1
            findings["failures"].append({"program_id": pid, "reason": "malformed_still_present"})
        if not check.get("accept"):
            findings["failures"].append({
                "program_id": pid,
                "name": p.canonical_institution_name,
                "tier": p.canonical_level,
                "kind": kind,
                "reason": check.get("classify_reason") or check.get("reason"),
                "soft404": check.get("soft404"),
                "title": check.get("title"),
            })
        # Always store compact per-record for required categories
        if (
            kind == "questionnaire"
            or p.canonical_level in {"naia", "juco", "cccaa"}
            or pid in new_ready_ids  # all new ready tracked compactly
        ):
            per_record.append({
                "program_id": pid,
                "name": p.canonical_institution_name,
                "tier": p.canonical_level,
                "kind": kind,
                "accept": check.get("accept"),
                "reason": check.get("classify_reason"),
                "host": redact_url(p.athletics_url),
                "path": redact_url(url),
            })

    # Soft-404 metrics
    reasons = Counter((r.get("rejection_reason") or "").split(":")[0] for r in soft)
    urls = [(r.get("candidate_url") or "") for r in soft]
    unique_urls = len(set(urls))
    programs = len({(r.get("program_id") or "") for r in soft})
    # Multi-category: same URL with different reason prefixes
    by_url: dict[str, set[str]] = {}
    for r in soft:
        u = r.get("candidate_url") or ""
        by_url.setdefault(u, set()).add((r.get("rejection_reason") or "").split(":")[0])
    multi = sum(1 for u, rs in by_url.items() if len(rs) > 1)

    random.seed(7)
    soft_sample = soft if len(soft) <= 20 else random.sample(soft, 20)
    soft_sample_review = []
    for r in soft_sample:
        soft_sample_review.append({
            "program_id": r.get("program_id"),
            "kind": r.get("requested_kind"),
            "reason": r.get("rejection_reason"),
            "url": redact_url(r.get("candidate_url") or ""),
        })

    generic_sample = [r for r in soft if "generic_athletics" in (r.get("rejection_reason") or "")][:10]
    weak_sample = [r for r in soft if "weak_staff" in (r.get("rejection_reason") or "") or "dead" in (r.get("rejection_reason") or "")][:10]

    # Draft safety on universe
    draft_stats = {
        "draft_eligible_total": sum(1 for p in active if is_draft_eligible(p)),
        "draft_from_questionnaire": sum(
            1 for p in active if is_draft_eligible(p) and p.contact_readiness == "verified_recruiting_questionnaire"
        ),
        "draft_from_staff": sum(
            1 for p in active if is_draft_eligible(p) and p.contact_readiness == "verified_staff_directory"
        ),
        "draft_football_only": sum(
            1 for p in active if is_draft_eligible(p) and p.contact_readiness == "verified_football_page"
        ),
        "draft_athletics_only": sum(
            1 for p in active if is_draft_eligible(p) and p.contact_readiness == "verified_athletics_page"
        ),
        "draft_needs_enrichment": sum(
            1 for p in active if is_draft_eligible(p) and p.contact_readiness == "needs_contact_enrichment"
        ),
        "draft_from_rejected_ids": sum(
            1 for pid in recon["rejected_batch_002_candidates"] if is_draft_eligible(by_id[pid])
        ),
    }

    # Platform rollup from source manifest
    manifest = json.loads(
        (CANONICAL / "football_contact_enrichment_batch_002_source_manifest.json").read_text(encoding="utf-8")
    )
    platform_hosts = Counter()
    platform_ready = Counter()
    for src in manifest.get("sources") or []:
        plat = src.get("platform_type") or "unknown"
        if src.get("athletics_host"):
            platform_hosts[plat] += 1
        if src.get("contact_readiness") in READY and src.get("program_id") in new_ready_ids | set(
            recon["ready_before_batch_002"]
        ):
            # only count if currently ready
            pid = src.get("program_id")
            if pid in by_id and is_outreach_ready(by_id[pid]):
                platform_ready[plat] += 1

    out = {
        "rejected_questionnaire_audit": rejected_audit,
        "new_ready_findings": findings,
        "new_ready_records": per_record,
        "soft404": {
            "rows": len(soft),
            "unique_urls": unique_urls,
            "unique_programs": programs,
            "reason_counts": dict(reasons),
            "urls_with_multiple_reason_categories": multi,
            "sample_20": soft_sample_review,
            "generic_sample_10": [
                {"program_id": r.get("program_id"), "reason": r.get("rejection_reason"), "url": redact_url(r.get("candidate_url") or "")}
                for r in generic_sample
            ],
            "weak_staff_sample_10": [
                {"program_id": r.get("program_id"), "reason": r.get("rejection_reason"), "url": redact_url(r.get("candidate_url") or "")}
                for r in weak_sample
            ],
        },
        "draft_stats": draft_stats,
        "platform": {
            "hosts": dict(platform_hosts),
            "ready_in_batch_sources_currently_ready": dict(platform_ready),
        },
        "universe": {
            "active": len(active),
            "ready": sum(1 for p in active if is_outreach_ready(p)),
            "eligible": sum(1 for p in active if p.program_status == "active"),
        },
    }
    (OUT / "quality_audit.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print("rejected", len(rejected_audit))
    print("new_ready_reviewed", findings["reviewed"], "failures", len(findings["failures"]))
    for f in findings["failures"][:20]:
        print("FAIL", f)
    print("draft_stats", draft_stats)
    print("soft unique_urls", unique_urls, "programs", programs, "multi", multi)
    return 0 if not findings["failures"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
