import {
  conceptsForPhases,
  parseFootballPositionId,
  positionSpecificPhases,
  sideForPosition,
  UNIVERSAL_DEFENSE_PHASES,
  UNIVERSAL_OFFENSE_PHASES,
  type FootballPhaseCategory,
  type FootballPositionId,
  type FootballTaxonomyConcept,
} from "../taxonomy-v1";

export type FootballIdentityQuestionSet = {
  primaryPosition: FootballPositionId | null;
  secondaryPositions: FootballPositionId[];
  includeSpecialTeams: boolean;
  sides: Array<"offense" | "defense" | "special_teams">;
  phases: FootballPhaseCategory[];
  concepts: FootballTaxonomyConcept[];
};

function uniquePositions(
  primary: FootballPositionId | null,
  secondary: FootballPositionId[],
): FootballPositionId[] {
  const out: FootballPositionId[] = [];
  const seen = new Set<FootballPositionId>();
  for (const position of [primary, ...secondary]) {
    if (!position || seen.has(position)) continue;
    seen.add(position);
    out.push(position);
  }
  return out;
}

export function resolveFootballIdentityQuestions(input: {
  primaryPosition?: string | null;
  secondaryPositions?: Array<string | null | undefined>;
  includeSpecialTeams?: boolean;
}): FootballIdentityQuestionSet {
  const primaryPosition = parseFootballPositionId(input.primaryPosition);
  const secondaryPositions = (input.secondaryPositions ?? [])
    .map((value) => parseFootballPositionId(value))
    .filter((value): value is FootballPositionId => Boolean(value))
    .filter((value) => value !== primaryPosition);

  const positions = uniquePositions(primaryPosition, secondaryPositions);
  const includeSpecialTeams =
    Boolean(input.includeSpecialTeams) ||
    positions.some((position) => sideForPosition(position) === "special_teams");

  if (!primaryPosition) {
    return {
      primaryPosition: null,
      secondaryPositions,
      includeSpecialTeams,
      sides: includeSpecialTeams ? ["special_teams"] : [],
      phases: includeSpecialTeams ? ["special_teams"] : [],
      concepts: includeSpecialTeams ? conceptsForPhases(["special_teams"]) : [],
    };
  }

  const sides = new Set<"offense" | "defense" | "special_teams">();
  const phases: FootballPhaseCategory[] = [];
  const seenPhase = new Set<FootballPhaseCategory>();

  const addPhases = (next: readonly FootballPhaseCategory[]) => {
    for (const phase of next) {
      if (seenPhase.has(phase)) continue;
      seenPhase.add(phase);
      phases.push(phase);
    }
  };

  for (const position of positions) {
    const side = sideForPosition(position);
    sides.add(side);
    if (side === "offense") addPhases(UNIVERSAL_OFFENSE_PHASES);
    if (side === "defense") addPhases(UNIVERSAL_DEFENSE_PHASES);
    addPhases(positionSpecificPhases(position));
  }

  if (includeSpecialTeams) {
    sides.add("special_teams");
    addPhases(["special_teams"]);
  }

  return {
    primaryPosition,
    secondaryPositions,
    includeSpecialTeams,
    sides: [...sides],
    phases,
    concepts: conceptsForPhases(phases),
  };
}
