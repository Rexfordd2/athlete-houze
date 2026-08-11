"""Athlete target board and urgent athlete pass."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from .best_contact_path import select_best_contact_path_for_organization
from .config import (
    OUTPUT_ATHLETE_CONTACT_PLAN,
    OUTPUT_ATHLETE_MISSING_PROOF,
    OUTPUT_ATHLETE_OUTREACH_DRAFTS,
    OUTPUT_ATHLETE_TARGET_BOARD,
    OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
    OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES,
    OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
    OUTPUT_CONTACTS,
    OUTPUT_OPPORTUNITIES,
    OUTPUT_ORGS,
    OUTPUT_URGENT_ATHLETE_BOARD,
    OUTPUT_URGENT_MANUAL_REVIEW,
    OUTPUT_URGENT_OUTREACH_DRAFTS,
    OUTPUT_URGENT_PARENT_COACH_SUMMARY,
    OUTPUT_URGENT_VERIFIED_CONTACTS,
    ensure_dirs,
)
from .csv_io import (
    ATHLETE_CONTACT_PLAN_FIELDS,
    ATHLETE_MISSING_PROOF_FIELDS,
    ATHLETE_OUTREACH_DRAFT_FIELDS,
    ATHLETE_TARGET_BOARD_FIELDS,
    CONTACT_FIELDNAMES,
    URGENT_ATHLETE_BOARD_FIELDS,
    URGENT_PARENT_COACH_SUMMARY_FIELDS,
    read_csv,
    write_csv,
)
from .athlete_level_taxonomy import (
    derive_athlete_intent,
    expand_desired_levels,
    level_match_type,
    normalize_opportunity_level,
)
from .types import FootballContact, FootballOpportunity, FootballOrganization, row_to_contact, row_to_opportunity, row_to_org
from .verification import verify_contact_row

# Back-compat alias map (tests / older callers). Prefer athlete_level_taxonomy.
LEVEL_MATCH = {
    "high_school": {"high_school"},
    "college_fbs": {"college_fbs"},
    "college_fcs": {"college_fcs"},
    "college_d2": {"college_d2"},
    "college_d3": {"college_d3"},
    "college": {"college_fbs", "college_fcs", "college_d2", "college_d3", "naia", "juco", "cccaa", "club_college"},
    "juco": {"juco"},
    "naia": {"naia"},
    "cccaa": {"cccaa"},
    "flag": {"flag_youth", "flag_adult", "flag_elite"},
    "youth": {"youth"},
    "semi_pro": {"semi_pro", "adult_amateur"},
    "international": {"international_federation", "international_club", "international_league"},
}


def _parse_levels(raw: str) -> set[str]:
    return set(expand_desired_levels(raw))


def _missing_proof(athlete: dict[str, str]) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    aid = athlete.get("athlete_id", "")
    if not athlete.get("film_link_optional"):
        items.append({"athlete_id": aid, "proof_item": "Game or training film link", "priority": "high", "notes": "Coaches need film to evaluate fit"})
    if not athlete.get("profile_link_optional"):
        items.append({"athlete_id": aid, "proof_item": "Athlete profile or resume link", "priority": "medium", "notes": "Link HUDL, MaxPreps, or team page if public"})
    if not athlete.get("position"):
        items.append({"athlete_id": aid, "proof_item": "Primary position", "priority": "high", "notes": "Required for position-coach routing"})
    if not athlete.get("grad_year"):
        items.append({"athlete_id": aid, "proof_item": "Graduation year", "priority": "medium", "notes": "Helps filter level-appropriate targets"})
    return items


def score_org_breakdown(
    org: FootballOrganization,
    athlete: dict[str, str],
    contacts: list[FootballContact],
) -> dict[str, Any]:
    """Deterministic score components. Level/pathway fit dominates; confidence never unlocks ineligible orgs."""
    intent = derive_athlete_intent(athlete)
    org_level = normalize_opportunity_level(org.opportunity_level)
    match = level_match_type(org.opportunity_level, intent)

    level_fit = 0
    if match == "exact":
        level_fit = 35
    elif match == "adjacent_same_family":
        level_fit = 28
    elif match == "same_family_expansion":
        level_fit = 18

    states = [s.strip().upper() for s in athlete.get("states_regions", "").replace(";", ",").split(",") if s.strip()]
    geo = 0
    if states and org.state_province.upper() in states:
        geo = 20
    elif states:
        # Light neighboring-state bonus without importing expansion (avoid cycles).
        _NEIGHBORS = {
            "TX": {"OK", "AR", "LA", "NM"},
            "CA": {"OR", "NV", "AZ"},
            "FL": {"GA", "AL"},
            "NY": {"VT", "MA", "CT", "NJ", "PA"},
            "OK": {"KS", "MO", "AR", "TX", "NM", "CO"},
            "LA": {"TX", "AR", "MS"},
            "AR": {"MO", "TN", "MS", "LA", "TX", "OK"},
            "NM": {"CO", "OK", "TX", "AZ", "UT"},
        }
        nearby: set[str] = set()
        for st in states:
            nearby.update(_NEIGHBORS.get(st, set()))
        if org.state_province.upper() in nearby:
            geo = 12
        else:
            geo = 4
    else:
        geo = 8

    if org.country.upper() not in (
        athlete.get("country_preference", "US").upper(),
        "US",
        "",
    ) and athlete.get("country_preference", "US").upper() != org.country.upper():
        geo = max(0, geo - 8)

    academic = 0
    academic_status = "not_provided"
    gpa_raw = (athlete.get("academic_gpa_optional") or "").strip()
    if gpa_raw:
        try:
            gpa = float(gpa_raw)
            academic_status = "provided"
            if gpa >= 3.0:
                academic = 15
            elif gpa >= 2.5:
                academic = 10
            else:
                academic = 5
        except ValueError:
            academic_status = "unparsed"
            academic = 5

    position_fit = 0
    if athlete.get("position"):
        # Position/scheme preference: modest boost when org has recruiting URL / complete coverage.
        position_fit = 8
        if org.recruiting_url or org.coverage_status == "complete_enough":
            position_fit = 15

    org_contacts = [c for c in contacts if c.organization_id == org.organization_id]
    usable = [c for c in org_contacts if c.athlete_use_allowed]
    contact_quality = 0
    if usable:
        contact_quality = min(
            10,
            max(
                {
                    "verified_current": 10,
                    "verified_recent": 8,
                    "fallback_only": 2,
                    "needs_recheck": 1,
                }.get(c.verification_status, 0)
                for c in usable
            ),
        )

    freshness = 0
    if org.coverage_status == "complete_enough":
        freshness = 5
    elif org.coverage_status:
        freshness = 2

    # Org confidence is a tiny tie-breaker only (max 5), never a pathway unlock.
    try:
        conf = int(org.confidence or 0)
    except (TypeError, ValueError):
        conf = 0
    confidence_tiebreak = min(5, max(0, conf // 20))

    total = level_fit + geo + academic + position_fit + contact_quality + freshness + confidence_tiebreak
    components = {
        "level_fit": level_fit,
        "geography": geo,
        "academic": academic,
        "position": position_fit,
        "contact_quality": contact_quality,
        "freshness": freshness,
        "confidence_tiebreak": confidence_tiebreak,
    }
    return {
        "total": total,
        "components": components,
        "components_str": "|".join(f"{k}:{v}" for k, v in components.items()),
        "academic_status": academic_status,
        "org_level": org_level,
        "level_match_type": match,
        "intent_family": intent.primary_family,
    }


def _score_org_for_athlete(
    org: FootballOrganization,
    athlete: dict[str, str],
    contacts: list[FootballContact],
) -> int:
    return int(score_org_breakdown(org, athlete, contacts)["total"])


def _draft_outreach(athlete: dict[str, str], org_name: str, path_label: str) -> tuple[str, str]:
    name = athlete.get("athlete_name_optional") or "Athlete"
    position = athlete.get("position") or "[position]"
    grad = athlete.get("grad_year") or "[grad year]"
    film = athlete.get("film_link_optional") or "[film link — add before sending]"
    subject = f"Inquiry — {position} · Class of {grad} · {org_name}"
    body = (
        f"Hello,\n\n"
        f"My name is {name}. I am a {position} in the class of {grad} looking for the best next football pathway.\n\n"
        f"I reviewed your official {path_label} page and wanted to introduce myself respectfully.\n"
        f"Film: {film}\n\n"
        f"I understand replies are not guaranteed. Thank you for your time.\n\n"
        f"Draft only — personalize before copy/paste. No email is sent by Athlete Houze."
    )
    return subject, body


def _seven_day_plan(
    athlete_id: str,
    targets: list[dict[str, str]],
) -> list[dict[str, str]]:
    plan: list[dict[str, str]] = []
    actions = [
        "Confirm film and profile links are public and current",
        "Pick top 5 targets by verification status",
        "Open each official source URL and verify contact name/title",
        "Personalize draft outreach for target 1–2",
        "Send manually (copy-only) if parent/coach approves",
        "Log follow-up dates; no bulk sends",
        "Recheck any needs_recheck contacts before next batch",
    ]
    for day, action in enumerate(actions, start=1):
        org = targets[min(day - 1, len(targets) - 1)] if targets else {}
        plan.append({
            "athlete_id": athlete_id,
            "day": str(day),
            "action": action,
            "organization_name": org.get("organization_name", ""),
            "contact_path": org.get("best_contact_path_type", ""),
            "verification_status": org.get("verification_status", ""),
            "notes": "Draft-only · human-reviewed outreach",
        })
    return plan


def load_engine_data() -> tuple[list[FootballOrganization], list[FootballContact], list[FootballOpportunity]]:
    """Load recommendation universe + contacts.

    When the program registry exists, it is the complete candidate universe.
    Contact-lake organizations enrich matching programs but do not gate existence.
    """
    from .config import (
        OUTPUT_ENGINE_PROGRAM_UNIVERSE,
        OUTPUT_ACTIVE_FOOTBALL_PROGRAMS,
    )
    from .program_registry.merge import (
        apply_contact_enrichment,
        program_to_organization,
        remap_contacts_to_program_ids,
    )
    from .program_registry.model import FootballProgram

    contact_path = OUTPUT_CONTACT_LAKE_ALL_CONTACTS if OUTPUT_CONTACT_LAKE_ALL_CONTACTS.exists() else OUTPUT_CONTACTS
    opp_path = OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES if OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES.exists() else OUTPUT_OPPORTUNITIES
    lake_org_path = OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS if OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS.exists() else OUTPUT_ORGS

    contacts = [row_to_contact(r) for r in read_csv(contact_path)]
    opps = [row_to_opportunity(r) for r in read_csv(opp_path)]
    lake_orgs = [row_to_org(r) for r in read_csv(lake_org_path)]

    if OUTPUT_ENGINE_PROGRAM_UNIVERSE.exists() or OUTPUT_ACTIVE_FOOTBALL_PROGRAMS.exists():
        universe_path = OUTPUT_ENGINE_PROGRAM_UNIVERSE
        active_path = OUTPUT_ACTIVE_FOOTBALL_PROGRAMS
    else:
        # Fall back to committed canonical data when outputs/ was cleaned.
        from .config import PROGRAM_REGISTRY_DIR
        canonical = PROGRAM_REGISTRY_DIR / "canonical"
        universe_path = canonical / "engine_program_universe.csv"
        active_path = canonical / "active_football_programs.csv"

    if universe_path.exists() or active_path.exists():
        if universe_path.exists():
            orgs = [row_to_org(r) for r in read_csv(universe_path)]
        else:
            programs = [FootballProgram.from_row(r) for r in read_csv(active_path)]
            programs = apply_contact_enrichment(programs, lake_orgs, contacts)
            orgs = [program_to_organization(p) for p in programs]
        # Preserve lake orgs that are outside the varsity college registry
        # (flag / semi-pro / international / etc.) so non-college intents still work.
        registry_ids = {o.organization_id for o in orgs}
        registry_names = {o.organization_name.casefold() for o in orgs}
        college_levels = {
            "college_fbs", "college_fcs", "college_d2", "college_d3",
            "naia", "juco", "cccaa", "club_college", "college",
        }
        for lake_org in lake_orgs:
            if lake_org.organization_id in registry_ids:
                continue
            if lake_org.organization_name.casefold() in registry_names:
                continue
            if (lake_org.opportunity_level or "").lower() in college_levels:
                # College tier orgs missing from registry would recreate the coverage bug.
                # Prefer registry-only for offered college tiers.
                continue
            orgs.append(lake_org)
        contacts = remap_contacts_to_program_ids(
            [FootballProgram.from_row(r) for r in read_csv(active_path)]
            if active_path.exists()
            else [],
            lake_orgs,
            contacts,
        ) if active_path.exists() else contacts
        return orgs, contacts, opps

    orgs = lake_orgs
    return orgs, contacts, opps


def build_athlete_target_board(
    athlete_csv: Path,
    *,
    max_targets: int = 50,
    urgent: bool = False,
) -> dict[str, int]:
    ensure_dirs()
    athletes = read_csv(athlete_csv)
    orgs, contacts, opps = load_engine_data()

    board_rows: list[dict[str, str]] = []
    plan_rows: list[dict[str, str]] = []
    draft_rows: list[dict[str, str]] = []
    proof_rows: list[dict[str, str]] = []
    urgent_board: list[dict[str, str]] = []
    urgent_contacts: list[dict[str, str]] = []
    urgent_drafts: list[dict[str, str]] = []
    urgent_summaries: list[dict[str, str]] = []
    urgent_manual: list[dict[str, str]] = []

    for athlete in athletes:
        aid = athlete.get("athlete_id", "athlete-1")
        context = dict(athlete)
        proof_rows.extend(_missing_proof(athlete))

        scored = [( _score_org_for_athlete(o, athlete, contacts), o) for o in orgs]
        scored.sort(key=lambda x: -x[0])

        athlete_targets: list[dict[str, str]] = []
        manual_for_athlete: list[dict[str, str]] = []

        for _, org in scored:
            if len(athlete_targets) >= max_targets:
                break
            org_contacts = [c for c in contacts if c.organization_id == org.organization_id]
            for c in org_contacts:
                verify_contact_row(c, org, athlete_context=context)

            best = select_best_contact_path_for_organization(org, org_contacts, opps, context)
            status = best.get("verification_status", "")

            if urgent:
                if status in ("stale", "do_not_use"):
                    continue
                if status == "manual_review":
                    manual_for_athlete.append({
                        "athlete_id": aid,
                        "organization_id": org.organization_id,
                        "organization_name": org.organization_name,
                        "source_url": best.get("best_contact_url", ""),
                        "verification_status": status,
                        "notes": best.get("warnings", "Manual review required"),
                    })
                    continue
                if status not in ("verified_current", "verified_recent", "fallback_only"):
                    continue

            if not best.get("best_contact_id") and not best.get("best_contact_url"):
                continue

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
                "next_action": best.get("next_action", ""),
                "warnings": best.get("warnings", ""),
                "missing_proof": missing,
            }
            athlete_targets.append(row)
            board_rows.append(row)

            if urgent:
                urgent_row = {**row, "urgency_rank": str(len(athlete_targets)), "why_this_target": best.get("why_this_contact", "")}
                urgent_board.append(urgent_row)
                bc = next((c for c in org_contacts if c.contact_id == best.get("best_contact_id")), None)
                if bc:
                    urgent_contacts.append(bc.to_row())

        plan_rows.extend(_seven_day_plan(aid, athlete_targets))

        for t in athlete_targets[: min(10, len(athlete_targets))]:
            subj, body = _draft_outreach(athlete, t["organization_name"], t["best_contact_path_type"])
            draft = {
                "athlete_id": aid,
                "organization_name": t["organization_name"],
                "draft_subject": subj,
                "draft_body": body,
                "follow_up_days": "7",
                "warnings": t.get("warnings", "") + " · Draft-only · personalize before use",
                "draft_only": "true",
            }
            draft_rows.append(draft)
            if urgent:
                urgent_drafts.append(draft)

        if urgent:
            verified_n = sum(1 for t in athlete_targets if t["verification_status"] in ("verified_current", "verified_recent"))
            fallback_n = sum(1 for t in athlete_targets if t["verification_status"] == "fallback_only")
            urgent_summaries.append({
                "athlete_id": aid,
                "summary_line": f"{len(athlete_targets)} pathway targets with verified contact paths for review this week",
                "target_count": str(len(athlete_targets)),
                "verified_count": str(verified_n),
                "fallback_count": str(fallback_n),
                "manual_review_count": str(len(manual_for_athlete)),
                "missing_proof_summary": ", ".join(p["proof_item"] for p in _missing_proof(athlete)[:4]) or "None flagged",
                "week_plan": "Verify sources → personalize drafts → manual send only → follow up in 7 days",
            })
            urgent_manual.extend(manual_for_athlete)

    write_csv(OUTPUT_ATHLETE_TARGET_BOARD, board_rows, ATHLETE_TARGET_BOARD_FIELDS)
    write_csv(OUTPUT_ATHLETE_CONTACT_PLAN, plan_rows, ATHLETE_CONTACT_PLAN_FIELDS)
    write_csv(OUTPUT_ATHLETE_OUTREACH_DRAFTS, draft_rows, ATHLETE_OUTREACH_DRAFT_FIELDS)
    write_csv(OUTPUT_ATHLETE_MISSING_PROOF, proof_rows, ATHLETE_MISSING_PROOF_FIELDS)

    if urgent:
        write_csv(OUTPUT_URGENT_ATHLETE_BOARD, urgent_board, URGENT_ATHLETE_BOARD_FIELDS)
        if urgent_contacts:
            write_csv(OUTPUT_URGENT_VERIFIED_CONTACTS, urgent_contacts, CONTACT_FIELDNAMES)
        write_csv(OUTPUT_URGENT_OUTREACH_DRAFTS, urgent_drafts, ATHLETE_OUTREACH_DRAFT_FIELDS)
        write_csv(OUTPUT_URGENT_PARENT_COACH_SUMMARY, urgent_summaries, URGENT_PARENT_COACH_SUMMARY_FIELDS)
        if urgent_manual:
            write_csv(OUTPUT_URGENT_MANUAL_REVIEW, urgent_manual, [
                "athlete_id", "organization_id", "organization_name", "source_url",
                "verification_status", "notes",
            ])

    return {
        "athletes": len(athletes),
        "targets": len(board_rows),
        "urgent_targets": len(urgent_board),
    }


def urgent_athlete_pass(athlete_csv: Path, *, max_targets: int = 25) -> dict[str, int]:
    return build_athlete_target_board(athlete_csv, max_targets=max_targets, urgent=True)
