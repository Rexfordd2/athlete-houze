/**
 * Sport-neutral customer catalog.
 *
 * One athlete identity can train in more than one sport. Football remains a
 * real sport in this list, and `/football` stays the football-specific flow.
 * Unknown codes are never relabeled as football.
 */

export const CUSTOMER_SPORTS = [
  {
    code: "football",
    label: "Football",
    positions: [
      ["QB", "Quarterback"],
      ["RB", "Running back"],
      ["WR", "Wide receiver"],
      ["TE", "Tight end"],
      ["OL", "Offensive line"],
      ["DL", "Defensive line"],
      ["LB", "Linebacker"],
      ["DB", "Defensive back"],
      ["K", "Kicker"],
      ["P", "Punter"],
      ["ATH", "Athlete"],
    ],
    events: ["game", "practice", "camp"],
    example: "A Friday game rep is football evidence, not a blended athleticism score.",
  },
  {
    code: "basketball",
    label: "Basketball",
    positions: [
      ["PG", "Point guard"],
      ["SG", "Shooting guard"],
      ["SF", "Small forward"],
      ["PF", "Power forward"],
      ["C", "Center"],
    ],
    events: ["game", "practice", "showcase"],
    example: "A practice shooting round stays basketball evidence for this athlete.",
  },
  {
    code: "soccer",
    label: "Soccer",
    positions: [
      ["GK", "Goalkeeper"],
      ["DEF", "Defender"],
      ["MID", "Midfielder"],
      ["FWD", "Forward"],
    ],
    events: ["match", "practice", "showcase"],
    example: "A match appearance is soccer evidence, scoped to this athlete.",
  },
  {
    code: "track-and-field",
    label: "Track and field",
    positions: [
      ["SPRINT", "Sprints"],
      ["DISTANCE", "Distance"],
      ["JUMP", "Jumps"],
      ["THROW", "Throws"],
      ["HURDLE", "Hurdles"],
    ],
    events: ["meet", "practice", "time trial"],
    example: "A meet mark is track evidence. It is not a football ranking.",
  },
  {
    code: "baseball",
    label: "Baseball",
    positions: [
      ["P", "Pitcher"],
      ["C", "Catcher"],
      ["IF", "Infielder"],
      ["OF", "Outfielder"],
      ["UT", "Utility"],
    ],
    events: ["game", "practice", "showcase"],
    example: "A bullpen session is baseball practice evidence, not verified recruiting merit.",
  },
] as const;

export type CustomerSportCode = (typeof CUSTOMER_SPORTS)[number]["code"];

/** Legacy setup value. It is not a sport and is never displayed as football. */
export const LEGACY_OTHER_SPORT = "other" as const;

export type StoredPrimarySport = CustomerSportCode | typeof LEGACY_OTHER_SPORT;

const BY_CODE = new Map(CUSTOMER_SPORTS.map((sport) => [sport.code, sport]));

export function isCustomerSportCode(value: string | null | undefined): value is CustomerSportCode {
  return Boolean(value && BY_CODE.has(value as CustomerSportCode));
}

export function customerSport(code: string | null | undefined) {
  if (!code) return undefined;
  return BY_CODE.get(code as CustomerSportCode);
}

/**
 * A stored sport the athlete actually chose. Missing and unknown values stay
 * unset. They are never rewritten to football.
 */
export function explicitStoredSport(
  value: string | null | undefined,
): StoredPrimarySport | null {
  if (value === LEGACY_OTHER_SPORT || isCustomerSportCode(value)) return value;
  return null;
}

/**
 * Label for UI. Football is used only when the stored sport is football.
 * "Other" is a chosen value. Missing and unknown values ask for a choice.
 */
export function sportDisplayName(code: string | null | undefined): string {
  const stored = explicitStoredSport(code);
  if (stored === LEGACY_OTHER_SPORT) return "Other";
  if (!stored) return "Choose your sport";
  return customerSport(stored)?.label ?? "Choose your sport";
}

/**
 * Label written onto a record such as a passport. A missing or unknown sport
 * stays blank. It is never stored as football, and the setup prompt is not a
 * sport name.
 */
export function storedSportLabel(code: string | null | undefined): string | null {
  const stored = explicitStoredSport(code);
  if (!stored) return null;
  return sportDisplayName(stored);
}

export function sportPositions(
  code: string | null | undefined,
): ReadonlyArray<{ value: string; label: string }> {
  const sport = customerSport(code);
  if (!sport) return [];
  return sport.positions.map(([value, label]) => ({ value, label }));
}

export function sportEvents(code: string | null | undefined): readonly string[] {
  return customerSport(code)?.events ?? [];
}

export function sportExample(code: string | null | undefined): string | null {
  return customerSport(code)?.example ?? null;
}

export function isPositionForSport(
  code: string | null | undefined,
  position: string | null | undefined,
): boolean {
  if (!position) return true;
  const choices = sportPositions(code);
  if (choices.length === 0) return false;
  return choices.some((row) => row.value === position);
}

/**
 * Additional sports are optional and cannot repeat the primary sport.
 * Unknown codes are dropped. Order is catalog order, not input order.
 */
export function normalizeAdditionalSports(
  primarySport: string | null | undefined,
  raw: readonly string[] | null | undefined,
): CustomerSportCode[] {
  const selected = new Set(
    (raw ?? []).filter((code): code is CustomerSportCode => isCustomerSportCode(code)),
  );
  if (isCustomerSportCode(primarySport)) selected.delete(primarySport);
  return CUSTOMER_SPORTS.map((sport) => sport.code).filter((code) => selected.has(code));
}

export function shortlistTitle(code: string | null | undefined): string {
  if (isCustomerSportCode(code)) return `${sportDisplayName(code)} shortlist`;
  return "Shortlist";
}

export function shortlistDetail(code: string | null | undefined, loading: boolean): string {
  if (loading) return "Loading saved programs…";
  if (isCustomerSportCode(code)) {
    return `Programs saved for ${sportDisplayName(code)} research. A save is not a scholarship offer or a likelihood score.`;
  }
  return "Programs you saved. A save is not a scholarship offer or a likelihood score.";
}

/**
 * Honest recruiting catalog notice. Football program rows stay football.
 * Other sports are not given football labels to fill missing program data.
 */
export function recruitingCatalogNotice(code: string | null | undefined): string {
  const stored = explicitStoredSport(code);
  if (stored === "football") {
    return "Football programs in the live college universe. Missing facts stay unknown.";
  }
  if (!stored) {
    return "This college list is not labeled with a sport until one is saved. Football program facts stay labeled football, and missing sports are not invented.";
  }
  const name = sportDisplayName(stored);
  return `${name} uses this college list. A program row is ${name} only when that sport is on file. Football program facts stay labeled football, and missing sports are not invented.`;
}
