import type { AgeBand } from "./types";

/**
 * Deterministic age-band derivation from intake fields.
 * Does not invent clinical age; uses competition level + grad year only.
 */
export function deriveAgeBand(
  currentLevel: string,
  gradYear: string | number,
  now: Date = new Date(),
): AgeBand {
  const year =
    typeof gradYear === "number"
      ? gradYear
      : Number.parseInt(String(gradYear).trim(), 10);
  if (!Number.isFinite(year)) {
    return "ambiguous";
  }

  const calendarYear = now.getUTCFullYear();

  if (currentLevel === "juco" || currentLevel === "college") {
    return "post_hs";
  }

  if (currentLevel === "high_school") {
    if (year >= calendarYear + 3) return "hs_underclass";
    if (year === calendarYear || year === calendarYear + 1 || year === calendarYear + 2) {
      return "hs_upperclass";
    }
    if (year < calendarYear) return "post_hs";
    return "hs_underclass";
  }

  return "ambiguous";
}

/** Youth / minor path for guardian share handling (football HS + u14). */
export function isYouthAthlete(
  ageBand: AgeBand,
  currentLevel: string,
): boolean {
  if (ageBand === "u14" || ageBand === "hs_underclass" || ageBand === "hs_upperclass") {
    return true;
  }
  return currentLevel === "high_school";
}

export function ageBandHelperLabel(ageBand: AgeBand): string | null {
  switch (ageBand) {
    case "hs_underclass":
      return "We treat this as high-school underclass based on grad year.";
    case "hs_upperclass":
      return "We treat this as high-school upperclass based on grad year.";
    case "post_hs":
      return "We treat this as post–high school based on level.";
    case "u14":
      return "Youth athlete path — parent/guardian involvement is required before sharing.";
    default:
      return null;
  }
}
