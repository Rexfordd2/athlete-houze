"""Deep athlete opportunity map — best 25 + additional 75 targets with RC-8 expansion."""

from __future__ import annotations

from pathlib import Path

from .athlete_board import (
    _draft_outreach,
    _missing_proof,
    _seven_day_plan,
    load_engine_data,
)
from .athlete_target_expansion import (
    EXPANSION_TIERS,
    build_expansion_metadata,
    rank_orgs_for_expansion,
    summarize_expansion_tiers,
)
from .best_contact_path import select_best_contact_path_for_organization
from .config import (
    OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS,
    OUTPUT_ATHLETE_BEST_25_TARGETS,
    OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS,
    OUTPUT_ATHLETE_MISSING_PROOF,
    OUTPUT_ATHLETE_OPPORTUNITY_MAP,
    OUTPUT_ATHLETE_OUTREACH_DRAFTS,
    OUTPUT_ATHLETE_PATHWAY_SUMMARY,
    OUTPUT_TARGET_EXPANSION_REPORT,
    ensure_dirs,
)
from .csv_io import (
    ATHLETE_MISSING_PROOF_FIELDS,
    ATHLETE_OPPORTUNITY_MAP_FIELDS,
    ATHLETE_OUTREACH_DRAFT_FIELDS,
    ATHLETE_PATHWAY_SUMMARY_FIELDS,
    read_csv,
    write_csv,
)
from .types import utc_now_iso
from .verification import verify_contact_row


def _tier_sort_key(tier: str) -> int:
    try:
        return EXPANSION_TIERS.index(tier)
    except ValueError:
        return len(EXPANSION_TIERS)


def build_athlete_opportunity_map(
    athlete_csv: Path,
    *,
    max_targets: int = 100,
    include_fallbacks: bool = False,
) -> dict[str, int]:
    ensure_dirs()
    athletes = read_csv(athlete_csv)
    orgs, contacts, opps = load_engine_data()

    map_rows: list[dict[str, str]] = []
    best_25_rows: list[dict[str, str]] = []
    additional_rows: list[dict[str, str]] = []
    summary_rows: list[dict[str, str]] = []
    draft_rows: list[dict[str, str]] = []
    proof_rows: list[dict[str, str]] = []
    manual_rows: list[dict[str, str]] = []
    expansion_notes: list[str] = []

    best_count = min(25, max_targets)
    additional_count = max(0, max_targets - best_count)

    for athlete in athletes:
        aid = athlete.get("athlete_id", "athlete-1")
        context = dict(athlete)
        proof_rows.extend(_missing_proof(athlete))

        scored_orgs = rank_orgs_for_expansion(orgs, athlete, contacts)
        athlete_targets: list[dict[str, str]] = []
        seen_org_ids: set[str] = set()
        nearby = remote = international = flag_alt = tackle_alt = college_alt = 0
        tier_counts: dict[str, int] = {t: 0 for t in EXPANSION_TIERS}

        for _, _tier_hint, org in scored_orgs:
            if len(athlete_targets) >= max_targets:
                break
            if org.organization_id in seen_org_ids:
                continue

            org_contacts = [c for c in contacts if c.organization_id == org.organization_id]
            for c in org_contacts:
                verify_contact_row(c, org, athlete_context=context)

            best = select_best_contact_path_for_organization(org, org_contacts, opps, context)
            status = best.get("verification_status", "")

            if status in ("stale", "do_not_use"):
                continue
            if status == "manual_review":
                manual_rows.append({
                    "athlete_id": aid,
                    "organization_id": org.organization_id,
                    "organization_name": org.organization_name,
                    "source_url": best.get("best_contact_url", ""),
                    "verification_status": status,
                    "notes": best.get("warnings", "Manual review required"),
                })
                continue
            if not include_fallbacks and status == "fallback_only":
                continue
            if status not in ("verified_current", "verified_recent", "fallback_only", "needs_recheck"):
                continue
            if not best.get("best_contact_id") and not best.get("best_contact_url"):
                continue

            is_fallback = status == "fallback_only"
            expansion = build_expansion_metadata(org, athlete, is_fallback=is_fallback, best_contact=best)
            tier = expansion["expansion_tier"]

            if not include_fallbacks and tier == "fallback_research":
                continue

            seen_org_ids.add(org.organization_id)
            rank = len(athlete_targets) + 1
            target_tier = "best_25" if rank <= best_count else "additional"
            tier_counts[tier] = tier_counts.get(tier, 0) + 1

            states = [s.strip().upper() for s in athlete.get("states_regions", "").replace(";", ",").split(",") if s.strip()]
            if states and org.state_province.upper() in states:
                nearby += 1
            elif org.country.upper() != athlete.get("country_preference", "US").upper():
                remote += 1
            if org.opportunity_level.startswith("international"):
                international += 1
            if org.football_type == "flag":
                flag_alt += 1
            if org.football_type == "tackle":
                tackle_alt += 1
            if org.opportunity_level.startswith("college") or org.opportunity_level in ("naia", "juco", "cccaa"):
                college_alt += 1

            warnings = best.get("warnings", "")
            if is_fallback:
                warnings = (warnings + " · Fallback-only — not an ideal fit").strip(" ·")
            if expansion.get("risk_warning"):
                warnings = (warnings + " · " + expansion["risk_warning"]).strip(" ·")

            missing = ", ".join(p["proof_item"] for p in _missing_proof(athlete)[:3])
            row = {
                "athlete_id": aid,
                "organization_id": org.organization_id,
                "organization_name": org.organization_name,
                "opportunity_level": org.opportunity_level,
                "best_contact_path_type": best.get("best_contact_path_type", ""),
                "best_contact_url": best.get("best_contact_url", ""),
                "best_email": best.get("best_email", ""),
                "verification_status": status,
                "contact_priority": best.get("priority", ""),
                "recheck_after": best.get("recheck_after", ""),
                "next_action": expansion.get("next_action", best.get("next_action", "")),
                "warnings": warnings,
                "missing_proof": missing,
                "target_tier": target_tier,
                "target_rank": str(rank),
                "pathway_type": expansion.get("pathway_type", org.football_type),
                "is_fallback": "true" if is_fallback else "false",
                "why_this_target": expansion.get("why_recommended", best.get("why_this_contact", "")),
                "expansion_tier": tier,
                "fit_reason": expansion.get("fit_reason", ""),
                "why_recommended": expansion.get("why_recommended", ""),
                "risk_warning": expansion.get("risk_warning", ""),
            }
            athlete_targets.append(row)
            map_rows.append(row)
            if target_tier == "best_25":
                best_25_rows.append(row)
            else:
                additional_rows.append(row)

        athlete_targets.sort(key=lambda r: (_tier_sort_key(r.get("expansion_tier", "")), int(r.get("target_rank", "999"))))

        for t in athlete_targets[: min(15, len(athlete_targets))]:
            subj, body = _draft_outreach(athlete, t["organization_name"], t["best_contact_path_type"])
            draft_rows.append({
                "athlete_id": aid,
                "organization_name": t["organization_name"],
                "draft_subject": subj,
                "draft_body": body,
                "follow_up_days": "7",
                "warnings": t.get("warnings", "") + " · Draft-only · personalize before use",
                "draft_only": "true",
            })

        total = len(athlete_targets)
        expansion_notes.append(
            f"## Athlete `{aid}`\n\n"
            f"- Total targets: **{total}** (best 25 cap: {best_count}, additional cap: {additional_count})\n"
            f"- Include fallbacks: **{include_fallbacks}**\n"
            f"- Manual review skipped: **{sum(1 for m in manual_rows if m.get('athlete_id') == aid)}**\n"
        )
        for tier in EXPANSION_TIERS:
            expansion_notes.append(f"- `{tier}`: **{tier_counts.get(tier, 0)}**")
        if total < max_targets:
            expansion_notes.append(
                f"\n> Only **{total}** usable targets found (max requested: {max_targets}). "
                "Remaining orgs lacked athlete-usable contacts or were excluded by verification policy.\n"
            )
        expansion_notes.append("")

        summary_rows.append({
            "athlete_id": aid,
            "best_25_count": str(min(total, best_count)),
            "additional_75_count": str(max(0, total - best_count)),
            "fallback_count": str(sum(1 for t in athlete_targets if t["is_fallback"] == "true")),
            "nearby_count": str(nearby),
            "remote_count": str(remote),
            "international_count": str(international),
            "flag_alternatives": str(flag_alt),
            "tackle_alternatives": str(tackle_alt),
            "college_alternatives": str(college_alt),
            "proof_gaps": ", ".join(p["proof_item"] for p in _missing_proof(athlete)[:4]) or "None flagged",
            "summary": (
                f"{total} targets: {min(total, best_count)} best + {max(0, total - best_count)} expanded · "
                f"tiers used: {', '.join(t for t in EXPANSION_TIERS if tier_counts.get(t, 0))}"
            ),
        })

    write_csv(OUTPUT_ATHLETE_OPPORTUNITY_MAP, map_rows, ATHLETE_OPPORTUNITY_MAP_FIELDS)
    write_csv(OUTPUT_ATHLETE_BEST_25_TARGETS, best_25_rows, ATHLETE_OPPORTUNITY_MAP_FIELDS)
    write_csv(OUTPUT_ATHLETE_ADDITIONAL_75_TARGETS, additional_rows, ATHLETE_OPPORTUNITY_MAP_FIELDS)
    write_csv(OUTPUT_ATHLETE_PATHWAY_SUMMARY, summary_rows, ATHLETE_PATHWAY_SUMMARY_FIELDS)
    write_csv(OUTPUT_ATHLETE_OUTREACH_DRAFTS, draft_rows, ATHLETE_OUTREACH_DRAFT_FIELDS)
    write_csv(OUTPUT_ATHLETE_MISSING_PROOF, proof_rows, ATHLETE_MISSING_PROOF_FIELDS)
    if manual_rows:
        write_csv(OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS, manual_rows, [
            "athlete_id", "organization_id", "organization_name", "source_url",
            "verification_status", "notes",
        ])

    tier_summary = summarize_expansion_tiers(map_rows)
    report_lines = [
        "# Target Expansion Report (RC-8)",
        "",
        f"Generated: {utc_now_iso()}",
        "",
        f"- Athletes processed: **{len(athletes)}**",
        f"- Total targets: **{len(map_rows)}**",
        f"- Best 25 rows: **{len(best_25_rows)}**",
        f"- Additional rows: **{len(additional_rows)}**",
        f"- Outreach drafts: **{len(draft_rows)}**",
        f"- Manual review: **{len(manual_rows)}**",
        f"- Max targets requested: **{max_targets}**",
        f"- Include fallbacks: **{include_fallbacks}**",
        "",
        "## Expansion tiers (all athletes)",
        "",
    ]
    for tier in EXPANSION_TIERS:
        report_lines.append(f"- `{tier}`: **{tier_summary.get(tier, 0)}**")
    report_lines.extend(["", *expansion_notes])
    OUTPUT_TARGET_EXPANSION_REPORT.write_text("\n".join(report_lines), encoding="utf-8")

    return {
        "athletes": len(athletes),
        "total_targets": len(map_rows),
        "best_25": len(best_25_rows),
        "additional": len(additional_rows),
        "manual_review": len(manual_rows),
        "outreach_drafts": len(draft_rows),
        "expansion_tiers": tier_summary,
    }
