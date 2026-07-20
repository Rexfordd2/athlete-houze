"""Canonical opportunity-level taxonomy and athlete recommendation intent.

Hard constraints for Top 25 must use this module. Confidence and contact quality
may rank eligible orgs but never override pathway-family mismatches.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

# ---------------------------------------------------------------------------
# Pathway families
# ---------------------------------------------------------------------------

PATHWAY_COLLEGE = "COLLEGE"
PATHWAY_PROFESSIONAL = "PROFESSIONAL"
PATHWAY_ADULT_ALTERNATIVE = "ADULT_ALTERNATIVE"
PATHWAY_HIGH_SCHOOL = "HIGH_SCHOOL"
PATHWAY_YOUTH = "YOUTH"
PATHWAY_FLAG = "FLAG"
PATHWAY_INTERNATIONAL = "INTERNATIONAL"
PATHWAY_UNKNOWN = "UNKNOWN"

COLLEGE_LEVELS = frozenset({
    "college_fbs",
    "college_fcs",
    "college_d2",
    "college_d3",
    "naia",
    "juco",
    "cccaa",
    "club_college",
})

PROFESSIONAL_LEVELS = frozenset({
    "nfl",
    "cfl",
    "ufl",
    "professional",
    "developmental_pro",
    "indoor_arena",
})

ADULT_ALTERNATIVE_LEVELS = frozenset({
    "semi_pro",
    "adult_amateur",
})

HIGH_SCHOOL_LEVELS = frozenset({"high_school"})
YOUTH_LEVELS = frozenset({"youth"})
FLAG_LEVELS = frozenset({"flag_youth", "flag_adult", "flag_elite"})
INTERNATIONAL_LEVELS = frozenset({
    "international_federation",
    "international_club",
    "international_league",
})
UNKNOWN_LEVELS = frozenset({"unknown", ""})

LEVEL_TO_FAMILY: dict[str, str] = {}
for _lvl in COLLEGE_LEVELS:
    LEVEL_TO_FAMILY[_lvl] = PATHWAY_COLLEGE
for _lvl in PROFESSIONAL_LEVELS:
    LEVEL_TO_FAMILY[_lvl] = PATHWAY_PROFESSIONAL
for _lvl in ADULT_ALTERNATIVE_LEVELS:
    LEVEL_TO_FAMILY[_lvl] = PATHWAY_ADULT_ALTERNATIVE
for _lvl in HIGH_SCHOOL_LEVELS:
    LEVEL_TO_FAMILY[_lvl] = PATHWAY_HIGH_SCHOOL
for _lvl in YOUTH_LEVELS:
    LEVEL_TO_FAMILY[_lvl] = PATHWAY_YOUTH
for _lvl in FLAG_LEVELS:
    LEVEL_TO_FAMILY[_lvl] = PATHWAY_FLAG
for _lvl in INTERNATIONAL_LEVELS:
    LEVEL_TO_FAMILY[_lvl] = PATHWAY_INTERNATIONAL

# Athlete/UI aliases → canonical levels (lowercase).
LEVEL_ALIASES: dict[str, str] = {
    "nfl": "nfl",
    "cfl": "cfl",
    "ufl": "ufl",
    "pro": "professional",
    "professional": "professional",
    "developmental_pro": "developmental_pro",
    "indoor_arena": "indoor_arena",
    "semi_pro": "semi_pro",
    "adult_amateur": "adult_amateur",
    "adult_recreational": "adult_amateur",
    "college_fbs": "college_fbs",
    "college_fcs": "college_fcs",
    "college_d2": "college_d2",
    "college_d3": "college_d3",
    "naia": "naia",
    "juco": "juco",
    "cccaa": "cccaa",
    "club_college": "club_college",
    "high_school": "high_school",
    "youth": "youth",
    "flag_youth": "flag_youth",
    "flag_adult": "flag_adult",
    "flag_elite": "flag_elite",
    "international_federation": "international_federation",
    "international_club": "international_club",
    "international_league": "international_league",
    "unknown": "unknown",
    # Generic / display aliases
    "college": "college",  # expands via LEVEL_EXPAND
    "flag": "flag",
    "international": "international",
    "fbs": "college_fbs",
    "fcs": "college_fcs",
    "d2": "college_d2",
    "d3": "college_d3",
    "division ii": "college_d2",
    "division i i": "college_d2",
    "ncaa division ii": "college_d2",
    "division iii": "college_d3",
    "ncaa division iii": "college_d3",
    "junior college": "juco",
    "ju.co": "juco",
}

# Expand generic athlete intents into concrete canonical levels.
# Only these literal tokens expand across a family. Specific levels stay exact.
GENERIC_FAMILY_TOKENS = frozenset({"college", "flag", "international", "semi_pro"})

LEVEL_EXPAND: dict[str, frozenset[str]] = {
    "college": COLLEGE_LEVELS,
    "flag": FLAG_LEVELS,
    "international": INTERNATIONAL_LEVELS,
    "semi_pro": frozenset({"semi_pro", "adult_amateur"}),
    # Specific levels — never silently broaden.
    "college_fbs": frozenset({"college_fbs"}),
    "college_fcs": frozenset({"college_fcs"}),
    "college_d2": frozenset({"college_d2"}),
    "college_d3": frozenset({"college_d3"}),
    "naia": frozenset({"naia"}),
    "juco": frozenset({"juco"}),
    "cccaa": frozenset({"cccaa"}),
    "club_college": frozenset({"club_college"}),
}

# Same-family neighboring levels for Top 25 relaxation (documented policy).
SAME_FAMILY_NEIGHBORS: dict[str, frozenset[str]] = {
    "college_fbs": frozenset({"college_fcs", "college_d2"}),
    "college_fcs": frozenset({"college_fbs", "college_d2", "naia", "juco"}),
    "college_d2": frozenset({"college_d3", "college_fcs", "college_fbs", "naia"}),
    "college_d3": frozenset({"college_d2", "naia", "juco"}),
    "naia": frozenset({"college_d2", "college_d3", "juco", "cccaa", "college_fcs"}),
    "juco": frozenset({"cccaa", "naia", "college_d2", "college_d3"}),
    "cccaa": frozenset({"juco", "naia", "college_d2", "college_d3"}),
    "club_college": frozenset({"college_d3", "naia", "juco"}),
    "flag_youth": frozenset({"flag_adult", "flag_elite"}),
    "flag_adult": frozenset({"flag_elite", "flag_youth"}),
    "flag_elite": frozenset({"flag_adult"}),
    "semi_pro": frozenset({"adult_amateur"}),
    "adult_amateur": frozenset({"semi_pro"}),
    "nfl": frozenset({"cfl", "ufl", "professional", "developmental_pro"}),
    "cfl": frozenset({"nfl", "ufl", "professional", "developmental_pro"}),
    "ufl": frozenset({"nfl", "cfl", "professional", "developmental_pro"}),
    "professional": frozenset({"nfl", "cfl", "ufl", "developmental_pro", "indoor_arena"}),
    "developmental_pro": frozenset({"professional", "indoor_arena", "ufl"}),
    "indoor_arena": frozenset({"developmental_pro", "semi_pro"}),
}


@dataclass(frozen=True)
class AthleteIntent:
    """Derived recommendation intent from athlete desired levels."""

    raw_desired: tuple[str, ...]
    canonical_desired: frozenset[str]
    families: frozenset[str]
    primary_family: str
    exact_levels: frozenset[str]
    adjacent_levels: frozenset[str]
    top25_levels: frozenset[str]
    additional_levels: frozenset[str]
    allows_professional: bool
    allows_adult_alternative: bool
    empty_desired: bool
    has_generic_family_token: bool
    notes: tuple[str, ...]


def normalize_token(raw: str) -> str:
    token = (raw or "").strip().lower().replace("_", " ").replace("-", " ")
    token = " ".join(token.split())
    # Restore underscore form for known keys after space-normalization attempts.
    compact = token.replace(" ", "_")
    if compact in LEVEL_ALIASES:
        return LEVEL_ALIASES[compact]
    if token in LEVEL_ALIASES:
        return LEVEL_ALIASES[token]
    # Uppercase org values like NFL already lowercased above.
    if compact in LEVEL_TO_FAMILY or compact in LEVEL_EXPAND:
        return compact
    return compact if compact else "unknown"


def normalize_opportunity_level(raw: str) -> str:
    """Normalize an organization opportunity_level to a canonical lowercase value."""
    if raw is None:
        return "unknown"
    # Preserve direct uppercase aliases (NFL → nfl) via lower().
    lowered = str(raw).strip().lower()
    if not lowered:
        return "unknown"
    aliased = LEVEL_ALIASES.get(lowered, lowered)
    if aliased in LEVEL_EXPAND and aliased not in LEVEL_TO_FAMILY:
        # Generic tokens are not valid org levels.
        return "unknown"
    if aliased == "college":
        return "unknown"
    if aliased not in LEVEL_TO_FAMILY and aliased != "unknown":
        return "unknown"
    return aliased


def family_for_level(canonical_level: str) -> str:
    return LEVEL_TO_FAMILY.get(canonical_level, PATHWAY_UNKNOWN)


def parse_desired_level_tokens(raw: str) -> list[str]:
    parts = [p.strip() for p in (raw or "").replace(";", ",").split(",") if p.strip()]
    return parts


def expand_desired_levels(raw: str) -> frozenset[str]:
    """Expand athlete desired_levels into concrete canonical opportunity levels."""
    levels: set[str] = set()
    for part in parse_desired_level_tokens(raw):
        token = normalize_token(part)
        if token in LEVEL_EXPAND:
            levels.update(LEVEL_EXPAND[token])
        elif token in LEVEL_TO_FAMILY:
            levels.add(token)
        elif token == "unknown":
            continue
        else:
            # Unrecognized athlete token — ignore rather than inventing pro intent.
            continue
    return frozenset(levels)


def _neighbors_for(levels: Iterable[str]) -> frozenset[str]:
    out: set[str] = set()
    for lvl in levels:
        out.update(SAME_FAMILY_NEIGHBORS.get(lvl, frozenset()))
    return frozenset(out)


def derive_athlete_intent(athlete: dict[str, str]) -> AthleteIntent:
    raw_parts = tuple(parse_desired_level_tokens(athlete.get("desired_levels", "")))
    tokens = [normalize_token(p) for p in raw_parts]
    has_generic = any(t in GENERIC_FAMILY_TOKENS for t in tokens)
    exact = expand_desired_levels(athlete.get("desired_levels", ""))
    empty = not exact

    families = frozenset(family_for_level(lvl) for lvl in exact) - {PATHWAY_UNKNOWN}

    # No desired levels → do not guess professional / do not invent pathway.
    if empty:
        return AthleteIntent(
            raw_desired=raw_parts,
            canonical_desired=frozenset(),
            families=frozenset(),
            primary_family=PATHWAY_UNKNOWN,
            exact_levels=frozenset(),
            adjacent_levels=frozenset(),
            top25_levels=frozenset(),
            additional_levels=frozenset(),
            allows_professional=False,
            allows_adult_alternative=False,
            empty_desired=True,
            has_generic_family_token=False,
            notes=("No desired levels submitted — recommendations constrained; no professional inference.",),
        )

    # Same-family neighbors are Additional Alternatives only — never Best padding.
    adjacent = frozenset(
        lvl for lvl in (_neighbors_for(exact) - exact)
        if family_for_level(lvl) in families
    )

    # Best targets: exactly selected levels (or full family only when generic token used).
    top25 = frozenset(exact)

    # Additional: other same-family levels not explicitly selected.
    additional: set[str] = set()
    for fam in families:
        if fam == PATHWAY_COLLEGE:
            additional.update(COLLEGE_LEVELS)
        elif fam == PATHWAY_FLAG:
            additional.update(FLAG_LEVELS)
        elif fam == PATHWAY_INTERNATIONAL:
            additional.update(INTERNATIONAL_LEVELS)
        elif fam == PATHWAY_ADULT_ALTERNATIVE:
            additional.update(ADULT_ALTERNATIVE_LEVELS)
        elif fam == PATHWAY_PROFESSIONAL:
            additional.update(PROFESSIONAL_LEVELS)
        elif fam == PATHWAY_HIGH_SCHOOL:
            additional.update(HIGH_SCHOOL_LEVELS)
        elif fam == PATHWAY_YOUTH:
            additional.update(YOUTH_LEVELS)
    additional.difference_update(exact)
    additional.update(adjacent)

    primary = PATHWAY_COLLEGE if PATHWAY_COLLEGE in families else sorted(families)[0]
    notes: list[str] = []
    if not has_generic and len(exact) == 1:
        notes.append(
            f"Specific level request ({next(iter(exact))}) — Best targets are exact-only; "
            "same-family programs are Additional Alternatives."
        )

    return AthleteIntent(
        raw_desired=raw_parts,
        canonical_desired=exact,
        families=families,
        primary_family=primary,
        exact_levels=exact,
        adjacent_levels=adjacent,
        top25_levels=top25,
        additional_levels=frozenset(additional),
        allows_professional=PATHWAY_PROFESSIONAL in families,
        allows_adult_alternative=PATHWAY_ADULT_ALTERNATIVE in families,
        empty_desired=False,
        has_generic_family_token=has_generic,
        notes=tuple(notes),
    )


def is_eligible_for_best_target(org_level_raw: str, intent: AthleteIntent) -> tuple[bool, str]:
    """Best targets require an explicitly selected level (or generic-family expansion)."""
    return org_eligible_for_slot(org_level_raw, intent, slot="best_25")


def is_eligible_for_additional_alternative(
    org_level_raw: str, intent: AthleteIntent,
) -> tuple[bool, str]:
    """Additional alternatives are same-family levels not in the Best set."""
    return org_eligible_for_slot(org_level_raw, intent, slot="additional")


def org_eligible_for_slot(
    org_level_raw: str,
    intent: AthleteIntent,
    *,
    slot: str,
) -> tuple[bool, str]:
    """Hard eligibility for best_25 or additional slots.

    Returns (eligible, exclusion_reason_or_match_type).
    Expansion-tier scoring must never override this.
    """
    if intent.empty_desired:
        return False, "excluded_empty_desired_levels"

    canonical = normalize_opportunity_level(org_level_raw)
    fam = family_for_level(canonical)

    if fam == PATHWAY_UNKNOWN or canonical in UNKNOWN_LEVELS:
        return False, "excluded_unknown_level"

    if fam not in intent.families:
        return False, f"excluded_pathway_mismatch:{fam}"

    if slot == "best_25":
        if canonical not in intent.top25_levels:
            return False, f"excluded_not_selected_level:{canonical}"
        return True, "eligible_best_exact"

    # additional — relaxed same-family only (never duplicate Best levels here)
    if canonical in intent.top25_levels:
        return False, "excluded_belongs_in_best"
    if canonical not in intent.additional_levels:
        return False, f"excluded_not_additional_level:{canonical}"
    return True, "eligible_additional_relaxed"


def level_match_type(org_level_raw: str, intent: AthleteIntent) -> str:
    canonical = normalize_opportunity_level(org_level_raw)
    if canonical in intent.exact_levels:
        return "exact"
    if canonical in intent.adjacent_levels:
        return "adjacent_same_family"
    if canonical in intent.additional_levels:
        return "same_family_expansion"
    return "none"


# Athlete input-use audit (documentation + runtime tags).
ATHLETE_INPUT_AUDIT: dict[str, dict[str, str]] = {
    "current_level": {
        "classification": "eligibility_signal",
        "used": "yes",
        "effect": "Context for explanations; does not authorize professional pathways alone.",
    },
    "desired_levels": {
        "classification": "hard_constraint",
        "used": "yes",
        "effect": "Derives intent family and Top 25 / additional eligible levels.",
    },
    "position": {
        "classification": "scoring_feature",
        "used": "partial",
        "effect": "Passed to contact relevance when available; not a pathway gate.",
    },
    "grad_year": {
        "classification": "eligibility_signal",
        "used": "yes",
        "effect": "Explanation / proof gaps only — never authorizes pro or semi-pro alone.",
    },
    "states_regions": {
        "classification": "scoring_feature",
        "used": "yes",
        "effect": "Geography fit and nearby/national tier classification within eligible levels.",
    },
    "country_preference": {
        "classification": "hard_constraint",
        "used": "yes",
        "effect": "Country mismatch soft-penalized; international orgs require international intent.",
    },
    "football_type": {
        "classification": "hard_constraint",
        "used": "yes",
        "effect": "Must match org football_type (or both); does not imply level fit.",
    },
    "radius_miles": {
        "classification": "currently_unused",
        "used": "no",
        "effect": "Accepted on intake; radius not yet applied as a numeric hard filter.",
    },
    "academic_gpa_optional": {
        "classification": "scoring_feature",
        "used": "partial",
        "effect": "Small academic fit boost when present; never overrides level intent.",
    },
    "film_link_optional": {
        "classification": "explanation_only",
        "used": "yes",
        "effect": "Missing-proof / draft text only — film quality is not scored.",
    },
    "profile_link_optional": {
        "classification": "explanation_only",
        "used": "yes",
        "effect": "Missing-proof / draft text only — profile quality is not scored.",
    },
    "urgency": {
        "classification": "currently_unused",
        "used": "no",
        "effect": "Accepted on intake; does not change ranking or unlock pro pathways.",
    },
    "notes": {
        "classification": "currently_unused",
        "used": "no",
        "effect": "Accepted on intake; free text is not parsed for ranking.",
    },
}
