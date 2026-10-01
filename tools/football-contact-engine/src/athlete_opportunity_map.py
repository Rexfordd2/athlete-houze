"""Deep athlete opportunity map — exact Best targets + separate Additional Alternatives."""

from __future__ import annotations

from collections import Counter
from pathlib import Path
from typing import Any

from .athlete_board import (
    _draft_outreach,
    _missing_proof,
    load_engine_data,
)
from .athlete_level_taxonomy import (
    PROFESSIONAL_LEVELS,
    derive_athlete_intent,
    is_eligible_for_additional_alternative,
    is_eligible_for_best_target,
    normalize_opportunity_level,
)
from .athlete_target_expansion import (
    BEST25_TIERS,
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
from .types import FootballContact, FootballOpportunity, FootballOrganization, utc_now_iso
from .verification import verify_contact_row


def _tier_sort_key(tier: str) -> int:
    try:
        return EXPANSION_TIERS.index(tier)
    except ValueError:
        return len(EXPANSION_TIERS)


def _distribution(rows: list[dict[str, str]]) -> str:
    counts = Counter(
        normalize_opportunity_level(r.get("opportunity_level", "")) for r in rows
    )
    if not counts:
        return ""
    return ";".join(f"{k}:{v}" for k, v in sorted(counts.items()))


def _try_materialize_target(
    *,
    aid: str,
    org: FootballOrganization,
    athlete: dict[str, str],
    context: dict[str, str],
    contacts: list[FootballContact],
    opps: list[FootballOpportunity],
    intent: Any,
    score_val: int,
    include_fallbacks: bool,
    target_tier: str,
    rank: int,
    manual_rows: list[dict[str, str]],
) -> dict[str, str] | None:
    org_contacts = [c for c in contacts if c.organization_id == org.organization_id]
    for c in org_contacts:
        verify_contact_row(c, org, athlete_context=context)

    best = select_best_contact_path_for_organization(org, org_contacts, opps, context)
    status = best.get("verification_status", "")

    if status in ("stale", "do_not_use"):
        return None
    if status == "manual_review":
        manual_rows.append({
            "athlete_id": aid,
            "organization_id": org.organization_id,
            "organization_name": org.organization_name,
            "source_url": best.get("best_contact_url", ""),
            "verification_status": status,
            "notes": best.get("warnings", "Manual review required"),
        })
        return None
    enrichment_only = "needs_contact_enrichment" in (best.get("warnings") or "").lower()
    if not include_fallbacks and status == "fallback_only" and not enrichment_only:
        return None
    if status not in ("verified_current", "verified_recent", "fallback_only", "needs_recheck"):
        return None
    if not best.get("best_contact_id") and not best.get("best_contact_url"):
        return None

    is_fallback = status == "fallback_only"
    expansion = build_expansion_metadata(
        org, athlete, is_fallback=is_fallback, best_contact=best,
        intent=intent, final_score=score_val,
    )
    tier = expansion["expansion_tier"]
    if not include_fallbacks and tier == "fallback_research":
        return None

    if target_tier == "best_25":
        if expansion.get("best25_eligible") != "true" or tier not in BEST25_TIERS:
            return None
    elif target_tier == "additional":
        # Relaxed alternatives may use adjacent_level / pathway_alternative / national_fit.
        if tier == "fallback_research" and not include_fallbacks:
            return None

    warnings = best.get("warnings", "")
    if is_fallback:
        warnings = (warnings + " · Fallback-only — not an ideal fit").strip(" ·")
    if expansion.get("risk_warning"):
        warnings = (warnings + " · " + expansion["risk_warning"]).strip(" ·")
    if target_tier == "additional":
        warnings = (
            warnings
            + " · Outside selected level — Additional Alternative only; not a Best target"
        ).strip(" ·")
        if expansion.get("relaxation_applied"):
            warnings = (warnings + " · " + expansion["relaxation_applied"]).strip(" ·")

    missing = ", ".join(p["proof_item"] for p in _missing_proof(athlete)[:3])
    return {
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
        "intent_family": expansion.get("intent_family", intent.primary_family),
        "requested_levels": expansion.get("requested_levels", ""),
        "organization_level": expansion.get("organization_level", ""),
        "level_match_type": expansion.get("level_match_type", ""),
        "geography_match_type": expansion.get("geography_match_type", ""),
        "football_type_match": expansion.get("football_type_match", ""),
        "academic_fit_status": expansion.get("academic_fit_status", ""),
        "eligibility_status": expansion.get("eligibility_status", ""),
        "final_score": expansion.get("final_score", ""),
        "score_components": expansion.get("score_components", ""),
        "hard_constraints_passed": expansion.get("hard_constraints_passed", ""),
        "relaxation_applied": expansion.get("relaxation_applied", ""),
        "exclusion_reason": expansion.get("exclusion_reason", ""),
    }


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
        intent = derive_athlete_intent(athlete)
        proof_rows.extend(_missing_proof(athlete))

        scored_orgs = rank_orgs_for_expansion(orgs, athlete, contacts)

        # Separate pools — never split a combined list by position.
        best_pool = [
            (score, tier, org) for score, tier, org in scored_orgs
            if is_eligible_for_best_target(org.opportunity_level, intent)[0]
        ]
        add_pool = [
            (score, tier, org) for score, tier, org in scored_orgs
            if is_eligible_for_additional_alternative(org.opportunity_level, intent)[0]
        ]

        athlete_best: list[dict[str, str]] = []
        athlete_add: list[dict[str, str]] = []
        seen_org_ids: set[str] = set()
        tier_counts: dict[str, int] = {t: 0 for t in EXPANSION_TIERS}
        nearby = remote = international = flag_alt = tackle_alt = college_alt = 0
        excluded_pro = sum(
            1 for o in orgs
            if normalize_opportunity_level(o.opportunity_level) in PROFESSIONAL_LEVELS
            or normalize_opportunity_level(o.opportunity_level) == "semi_pro"
        )
        excluded_unknown = sum(
            1 for o in orgs if normalize_opportunity_level(o.opportunity_level) == "unknown"
        )

        for score_val, _tier_hint, org in best_pool:
            if len(athlete_best) >= best_count:
                break
            if org.organization_id in seen_org_ids:
                continue
            row = _try_materialize_target(
                aid=aid, org=org, athlete=athlete, context=context,
                contacts=contacts, opps=opps, intent=intent, score_val=score_val,
                include_fallbacks=include_fallbacks, target_tier="best_25",
                rank=len(athlete_best) + 1, manual_rows=manual_rows,
            )
            if not row:
                continue
            seen_org_ids.add(org.organization_id)
            tier_counts[row["expansion_tier"]] = tier_counts.get(row["expansion_tier"], 0) + 1
            athlete_best.append(row)

        for score_val, _tier_hint, org in add_pool:
            if len(athlete_add) >= additional_count:
                break
            if org.organization_id in seen_org_ids:
                continue
            row = _try_materialize_target(
                aid=aid, org=org, athlete=athlete, context=context,
                contacts=contacts, opps=opps, intent=intent, score_val=score_val,
                include_fallbacks=include_fallbacks, target_tier="additional",
                rank=len(athlete_add) + 1, manual_rows=manual_rows,
            )
            if not row:
                continue
            seen_org_ids.add(org.organization_id)
            tier_counts[row["expansion_tier"]] = tier_counts.get(row["expansion_tier"], 0) + 1
            # Stamp additional-alternative metadata for operator/athlete clarity.
            if not row.get("relaxation_applied"):
                row["relaxation_applied"] = (
                    f"same_family_not_selected|requested={','.join(sorted(intent.exact_levels))}"
                    f"|returned={row.get('organization_level', '')}"
                )
            athlete_add.append(row)

        for row in athlete_best + athlete_add:
            states = [
                s.strip().upper()
                for s in athlete.get("states_regions", "").replace(";", ",").split(",")
                if s.strip()
            ]
            # Geography counters use org state from opportunity_level rows via stored fields.
            # Use organization_level / pathway only (state not on row) — approximate from fit.
            if row.get("geography_match_type") == "home_state":
                nearby += 1
            elif row.get("geography_match_type") == "national":
                remote += 1
            lvl = normalize_opportunity_level(row.get("opportunity_level", ""))
            if lvl.startswith("international"):
                international += 1
            if row.get("pathway_type") == "flag":
                flag_alt += 1
            if row.get("pathway_type") == "tackle":
                tackle_alt += 1
            if lvl.startswith("college") or lvl in ("naia", "juco", "cccaa", "club_college"):
                college_alt += 1

        athlete_targets = athlete_best + athlete_add
        map_rows.extend(athlete_targets)
        best_25_rows.extend(athlete_best)
        additional_rows.extend(athlete_add)

        # Drafts only from Best targets with actionable verified recruiting pathways.
        # Athletics-page-only / football-page-only targets are recommendation-eligible
        # but never auto-drafted.
        for t in athlete_best[: min(15, len(athlete_best))]:
            status = (t.get("verification_status") or "").lower()
            path_type = (t.get("best_contact_path_type") or "").lower()
            warnings_l = (t.get("warnings") or "").lower()
            if "needs_contact_enrichment" in warnings_l:
                continue
            if status == "fallback_only" and path_type in {
                "general_athletics", "unknown", "staff_directory",
            } and not t.get("best_contact_id"):
                # Staff directory without a verified named contact still should not
                # invent a personalized coach draft unless questionnaire/contact id exists.
                if path_type != "recruiting_questionnaire" and not t.get("best_email"):
                    continue
            if status == "fallback_only" and path_type == "general_athletics":
                continue
            if not t.get("best_contact_id") and status not in ("verified_current", "verified_recent"):
                if path_type != "recruiting_questionnaire":
                    continue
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

        best_filled = len(athlete_best)
        add_filled = len(athlete_add)
        shortfall = max(0, best_count - best_filled)
        requested = ",".join(sorted(intent.exact_levels)) or "(none)"
        best_dist = _distribution(athlete_best)
        add_dist = _distribution(athlete_add)

        if best_filled == 0:
            summary_text = (
                f"0 Best targets matched your selected level(s) ({requested}). "
                f"Contact-lake coverage is insufficient for an exact match. "
                f"Found {add_filled} same-family Additional Alternatives — not labeled Best."
            )
        elif shortfall > 0 and add_filled > 0 and not intent.has_generic_family_token:
            summary_text = (
                f"{best_filled} verified target(s) matched your selected level(s) ({requested}). "
                f"We found {add_filled} other same-family alternatives, but they are not included "
                f"in your Best list because you selected specific levels only. "
                f"Shortfall from 25: {shortfall}."
            )
        else:
            summary_text = (
                f"{best_filled} Best targets for selected levels ({requested}) · "
                f"{add_filled} Additional Alternatives · shortfall from 25: {shortfall}"
            )

        expansion_notes.append(
            f"## Athlete `{aid}`\n\n"
            f"- Intent family: **{intent.primary_family}**\n"
            f"- Generic family token: **{intent.has_generic_family_token}**\n"
            f"- Requested levels: **{requested}**\n"
            f"- Exact Best count: **{best_filled}** / {best_count}\n"
            f"- Additional Alternatives: **{add_filled}**\n"
            f"- Shortfall from 25: **{shortfall}**\n"
            f"- Best level distribution: **{best_dist or '(empty)'}**\n"
            f"- Relaxed level distribution: **{add_dist or '(empty)'}**\n"
            f"- Include fallbacks: **{include_fallbacks}**\n"
        )
        for tier in EXPANSION_TIERS:
            expansion_notes.append(f"- `{tier}`: **{tier_counts.get(tier, 0)}**")
        if shortfall > 0:
            expansion_notes.append(
                f"\n> Honest shortfall: **{best_filled}** exact Best targets. "
                "Did not promote Additional Alternatives into Best to fill 25 slots.\n"
            )
        expansion_notes.append("")

        summary_rows.append({
            "athlete_id": aid,
            "best_25_count": str(best_filled),
            "additional_75_count": str(add_filled),
            "fallback_count": str(sum(1 for t in athlete_targets if t["is_fallback"] == "true")),
            "nearby_count": str(nearby),
            "remote_count": str(remote),
            "international_count": str(international),
            "flag_alternatives": str(flag_alt),
            "tackle_alternatives": str(tackle_alt),
            "college_alternatives": str(college_alt),
            "proof_gaps": ", ".join(p["proof_item"] for p in _missing_proof(athlete)[:4]) or "None flagged",
            "summary": summary_text,
            "requested_levels": requested,
            "exact_best_count": str(best_filled),
            "additional_alternative_count": str(add_filled),
            "shortfall_from_25": str(shortfall),
            "best_level_distribution": best_dist,
            "relaxed_level_distribution": add_dist,
            "excluded_professional_count": str(excluded_pro),
            "excluded_unknown_count": str(excluded_unknown),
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
        "# Target Expansion Report (exact-level intent)",
        "",
        f"Generated: {utc_now_iso()}",
        "",
        f"- Athletes processed: **{len(athletes)}**",
        f"- Total targets: **{len(map_rows)}**",
        f"- Best 25 rows: **{len(best_25_rows)}**",
        f"- Additional Alternative rows: **{len(additional_rows)}**",
        f"- Outreach drafts (Best only): **{len(draft_rows)}**",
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
