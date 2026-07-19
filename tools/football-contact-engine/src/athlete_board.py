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
from .types import FootballContact, FootballOpportunity, FootballOrganization, row_to_contact, row_to_opportunity, row_to_org
from .verification import verify_contact_row

LEVEL_MATCH = {
    "high_school": {"high_school"},
    "college_fbs": {"college_fbs", "college_fcs", "college_d2", "college_d3", "naia", "juco", "cccaa"},
    "college": {"college_fbs", "college_fcs", "college_d2", "college_d3", "naia", "juco", "cccaa"},
    "juco": {"juco", "cccaa"},
    "naia": {"naia"},
    "flag": {"flag_youth", "flag_adult", "flag_elite"},
    "youth": {"youth", "flag_youth"},
    "semi_pro": {"semi_pro", "indoor_arena", "developmental_pro", "adult_amateur"},
    "international": {"international_federation", "international_club", "international_league"},
}


def _parse_levels(raw: str) -> set[str]:
    parts = [p.strip().lower() for p in raw.replace(";", ",").split(",") if p.strip()]
    levels: set[str] = set()
    for p in parts:
        if p in LEVEL_MATCH:
            levels.update(LEVEL_MATCH[p])
        else:
            levels.add(p)
    return levels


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


def _score_org_for_athlete(
    org: FootballOrganization,
    athlete: dict[str, str],
    contacts: list[FootballContact],
) -> int:
    score = int(org.confidence or 0)
    desired = _parse_levels(athlete.get("desired_levels", ""))
    if desired and org.opportunity_level in desired:
        score += 25
    states = [s.strip().upper() for s in athlete.get("states_regions", "").replace(";", ",").split(",") if s.strip()]
    if states and org.state_province.upper() in states:
        score += 15
    country = athlete.get("country_preference", "US").upper()
    if org.country.upper() == country or (country == "US" and org.country == "US"):
        score += 10
    ftype = athlete.get("football_type", "").lower()
    if ftype and org.football_type in (ftype, "both"):
        score += 10
    org_contacts = [c for c in contacts if c.organization_id == org.organization_id]
    usable = [c for c in org_contacts if c.athlete_use_allowed]
    if usable:
        best_status = max(
            {"verified_current": 30, "verified_recent": 20, "fallback_only": 5, "needs_recheck": 0}.get(
                c.verification_status, -10
            )
            for c in usable
        )
        score += best_status
    if org.coverage_status == "complete_enough":
        score += 10
    return score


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
    """Load hydrated contact lake data for athlete targeting (RC-8)."""
    org_path = OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS if OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS.exists() else OUTPUT_ORGS
    contact_path = OUTPUT_CONTACT_LAKE_ALL_CONTACTS if OUTPUT_CONTACT_LAKE_ALL_CONTACTS.exists() else OUTPUT_CONTACTS
    opp_path = OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES if OUTPUT_CONTACT_LAKE_ALL_OPPORTUNITIES.exists() else OUTPUT_OPPORTUNITIES
    orgs = [row_to_org(r) for r in read_csv(org_path)]
    contacts = [row_to_contact(r) for r in read_csv(contact_path)]
    opps = [row_to_opportunity(r) for r in read_csv(opp_path)]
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
