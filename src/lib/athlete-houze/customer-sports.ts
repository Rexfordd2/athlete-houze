/**
 * Sport-neutral customer catalog.
 *
 * One athlete identity can train in more than one sport. Football remains a
 * real sport in this list, and `/football` stays the football-specific flow.
 * Unknown codes are never relabeled as football. A sport in this catalog is
 * not a claim that recruiting program data exists for it.
 */

type RoleKind = "position" | "event" | "discipline" | "weight-class";
type SportDef = {
  code: string;
  label: string;
  roleKind: RoleKind;
  positions: ReadonlyArray<readonly [string, string]>;
  events: readonly string[];
  example: string;
};

const ROLE_LABELS: Record<RoleKind, string> = {
  position: "Position (optional)",
  event: "Event (optional)",
  discipline: "Discipline (optional)",
  "weight-class": "Weight class (optional)",
};

export const CUSTOMER_SPORTS = [
  {
    code: "football",
    label: "Football",
    roleKind: "position",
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
    roleKind: "position",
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
    roleKind: "position",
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
    roleKind: "event",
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
    code: "cross-country",
    label: "Cross country",
    roleKind: "event",
    positions: [
      ["5K", "5K"],
      ["8K", "8K"],
      ["10K", "10K"],
    ],
    events: ["race", "practice", "time trial"],
    example: "A race result is cross country evidence for this athlete.",
  },
  {
    code: "baseball",
    label: "Baseball",
    roleKind: "position",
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
  {
    code: "softball",
    label: "Softball",
    roleKind: "position",
    positions: [
      ["P", "Pitcher"],
      ["C", "Catcher"],
      ["IF", "Infielder"],
      ["OF", "Outfielder"],
      ["UT", "Utility"],
    ],
    events: ["game", "practice", "showcase"],
    example: "A softball game is softball evidence. It does not create a football profile.",
  },
  {
    code: "volleyball",
    label: "Volleyball",
    roleKind: "position",
    positions: [
      ["OH", "Outside hitter"],
      ["MB", "Middle blocker"],
      ["OPP", "Opposite"],
      ["SETTER", "Setter"],
      ["LIBERO", "Libero"],
      ["DS", "Defensive specialist"],
    ],
    events: ["match", "practice", "tournament"],
    example: "A match is volleyball evidence. Recruiting coverage is not invented for it.",
  },
  {
    code: "beach-volleyball",
    label: "Beach volleyball",
    roleKind: "position",
    positions: [
      ["BLOCKER", "Blocker"],
      ["DEFENDER", "Defender"],
    ],
    events: ["match", "practice", "tournament"],
    example: "A beach match stays beach volleyball evidence for this athlete.",
  },
  {
    code: "tennis",
    label: "Tennis",
    roleKind: "event",
    positions: [
      ["SINGLES", "Singles"],
      ["DOUBLES", "Doubles"],
    ],
    events: ["match", "practice", "tournament"],
    example: "A match result is tennis evidence, scoped to this athlete.",
  },
  {
    code: "golf",
    label: "Golf",
    roleKind: "event",
    positions: [],
    events: ["round", "practice", "tournament"],
    example: "A recorded round is golf evidence. It is not a recruiting ranking.",
  },
  {
    code: "wrestling",
    label: "Wrestling",
    roleKind: "weight-class",
    positions: [
      ["106", "106"],
      ["113", "113"],
      ["120", "120"],
      ["126", "126"],
      ["132", "132"],
      ["138", "138"],
      ["144", "144"],
      ["150", "150"],
      ["157", "157"],
      ["165", "165"],
      ["175", "175"],
      ["190", "190"],
      ["215", "215"],
      ["285", "285"],
    ],
    events: ["match", "practice", "tournament"],
    example: "A match is wrestling evidence for the saved weight class.",
  },
  {
    code: "swimming-and-diving",
    label: "Swimming and diving",
    roleKind: "discipline",
    positions: [
      ["FREE", "Freestyle"],
      ["BACK", "Backstroke"],
      ["BREAST", "Breaststroke"],
      ["FLY", "Butterfly"],
      ["IM", "Individual medley"],
      ["DIVE", "Diving"],
    ],
    events: ["meet", "practice", "time trial"],
    example: "A meet result stays swimming and diving evidence.",
  },
  {
    code: "water-polo",
    label: "Water polo",
    roleKind: "position",
    positions: [
      ["GK", "Goalkeeper"],
      ["DEF", "Defender"],
      ["CTR", "Center"],
      ["ATT", "Attacker"],
      ["UT", "Utility"],
    ],
    events: ["match", "practice", "tournament"],
    example: "A match is water polo evidence for this athlete.",
  },
  {
    code: "rowing",
    label: "Rowing",
    roleKind: "position",
    positions: [
      ["COX", "Coxswain"],
      ["PORT", "Port"],
      ["STARBOARD", "Starboard"],
      ["SCULL", "Scull"],
    ],
    events: ["race", "practice", "time trial"],
    example: "A race result is rowing evidence, scoped to this athlete.",
  },
  {
    code: "lacrosse",
    label: "Lacrosse",
    roleKind: "position",
    positions: [
      ["ATT", "Attack"],
      ["MID", "Midfield"],
      ["DEF", "Defense"],
      ["GK", "Goalkeeper"],
    ],
    events: ["game", "practice", "showcase"],
    example: "A game is lacrosse evidence. It does not assign a football position.",
  },
  {
    code: "field-hockey",
    label: "Field hockey",
    roleKind: "position",
    positions: [
      ["GK", "Goalkeeper"],
      ["DEF", "Defender"],
      ["MID", "Midfielder"],
      ["FWD", "Forward"],
    ],
    events: ["game", "practice", "tournament"],
    example: "A game is field hockey evidence for this athlete.",
  },
  {
    code: "ice-hockey",
    label: "Ice hockey",
    roleKind: "position",
    positions: [
      ["G", "Goalie"],
      ["D", "Defense"],
      ["F", "Forward"],
    ],
    events: ["game", "practice", "showcase"],
    example: "A game is ice hockey evidence, scoped to this athlete.",
  },
  {
    code: "gymnastics",
    label: "Gymnastics",
    roleKind: "discipline",
    positions: [
      ["FX", "Floor"],
      ["PH", "Pommel horse"],
      ["SR", "Rings"],
      ["VT", "Vault"],
      ["PB", "Parallel bars"],
      ["HB", "High bar"],
      ["BB", "Balance beam"],
      ["UB", "Uneven bars"],
    ],
    events: ["meet", "practice"],
    example: "A meet score is gymnastics evidence for the saved apparatus.",
  },
  {
    code: "fencing",
    label: "Fencing",
    roleKind: "discipline",
    positions: [
      ["FOIL", "Foil"],
      ["EPEE", "Epee"],
      ["SABRE", "Sabre"],
    ],
    events: ["bout", "practice", "tournament"],
    example: "A bout is fencing evidence for the saved weapon.",
  },
  {
    code: "rifle",
    label: "Rifle",
    roleKind: "discipline",
    positions: [
      ["SMALLBORE", "Smallbore"],
      ["AIR", "Air rifle"],
    ],
    events: ["match", "practice"],
    example: "A match score is rifle evidence. It is not a fitness grade.",
  },
  {
    code: "bowling",
    label: "Bowling",
    roleKind: "event",
    positions: [],
    events: ["game", "practice", "tournament"],
    example: "A recorded game is bowling evidence for this athlete.",
  },
  {
    code: "skiing",
    label: "Skiing",
    roleKind: "discipline",
    positions: [
      ["ALPINE", "Alpine"],
      ["NORDIC", "Nordic"],
    ],
    events: ["race", "practice"],
    example: "A race result is skiing evidence, scoped to this athlete.",
  },
] as const satisfies readonly SportDef[];

export type CustomerSportCode = (typeof CUSTOMER_SPORTS)[number]["code"];

export const CUSTOMER_SPORT_CODES = CUSTOMER_SPORTS.map((sport) => sport.code) as [
  CustomerSportCode,
  ...CustomerSportCode[],
];

/** The five codes stored before the catalog check was widened. */
export const ORIGINAL_ADDITIONAL_SPORT_CODES = [
  "football",
  "basketball",
  "soccer",
  "track-and-field",
  "baseball",
] as const;

/** Chosen when the athlete's sport is not in the catalog. Never displayed as football. */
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
 * "Other sport" is a chosen value. Missing and unknown values ask for a choice.
 */
export function sportDisplayName(code: string | null | undefined): string {
  const stored = explicitStoredSport(code);
  if (stored === LEGACY_OTHER_SPORT) return "Other sport";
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

export function sportRoleLabel(code: string | null | undefined): string | null {
  const sport = customerSport(code);
  if (!sport || sport.positions.length === 0) return null;
  return ROLE_LABELS[sport.roleKind];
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
 * Other sports are not given football labels or invented program coverage.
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
