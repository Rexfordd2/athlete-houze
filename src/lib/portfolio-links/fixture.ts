/**
 * Synthetic Avery's saved links. Not a production athlete, and not fetched
 * from Hudl or SportsRecruits.
 */

import { parsePortfolioUrl } from "./parse-url";
import {
  createIdFactory,
  emptyPortfolioState,
  grantPortfolioConsent,
  savePortfolioLink,
} from "./store";
import type { PortfolioActor, PortfolioLinkState } from "./types";

export const SYNTHETIC_PORTFOLIO_NOW = new Date("2026-10-12T21:00:00.000Z");

export const SYNTHETIC_HUDL_FILM_URL =
  "https://www.hudl.com/video/3/20706114/691a92c4762a2df8434fedf9";

export const SYNTHETIC_HUDL_EMBED_URL =
  "https://www.hudl.com/embed/video/3/20706114/691a92c4762a2df8434fedf9";

export const SYNTHETIC_SPORTSRECRUITS_URL =
  "https://sportsrecruits.com/athlete/synthetic_avery";

export const SYNTHETIC_AVERY = {
  athleteId: "22222222-2222-4222-8222-222222222222",
  userId: "11111111-1111-4111-8111-111111111111",
  displayName: "Synthetic Avery",
};

export const SYNTHETIC_BLAKE = {
  athleteId: "55555555-5555-4555-8555-555555555555",
  userId: "44444444-4444-4444-8444-444444444444",
  displayName: "Synthetic Blake",
};

export function syntheticAveryActor(): PortfolioActor {
  return {
    userId: SYNTHETIC_AVERY.userId,
    role: "athlete",
    athleteId: SYNTHETIC_AVERY.athleteId,
    authorizedAthleteIds: [SYNTHETIC_AVERY.athleteId],
  };
}

export function syntheticBlakeActor(): PortfolioActor {
  return {
    userId: SYNTHETIC_BLAKE.userId,
    role: "athlete",
    athleteId: SYNTHETIC_BLAKE.athleteId,
    authorizedAthleteIds: [SYNTHETIC_BLAKE.athleteId],
  };
}

/** Avery, looking at Blake's id. That view must stay empty. */
export function syntheticOtherFamilyActor(): PortfolioActor {
  return {
    userId: SYNTHETIC_BLAKE.userId,
    role: "athlete",
    athleteId: SYNTHETIC_AVERY.athleteId,
    authorizedAthleteIds: [SYNTHETIC_BLAKE.athleteId],
  };
}

function must<T extends { ok: true; state: PortfolioLinkState }>(
  result: { ok: boolean; state: PortfolioLinkState },
): T {
  if (!result.ok) {
    throw new Error("Synthetic portfolio fixture could not be saved.");
  }
  return result as T;
}

/**
 * One authorized Hudl film link and one SportsRecruits profile, both current,
 * neither imported yet. The next step is the manual label.
 */
export function syntheticPortfolioState(
  now: Date = SYNTHETIC_PORTFOLIO_NOW,
): PortfolioLinkState {
  const actor = syntheticAveryActor();
  const ids = createIdFactory("synthetic");
  let state = emptyPortfolioState();
  state = must(grantPortfolioConsent(state, actor, now)).state;
  state = must(
    savePortfolioLink(state, {
      actor,
      rawUrl: SYNTHETIC_HUDL_FILM_URL,
      now,
      ids,
    }),
  ).state;
  state = must(
    savePortfolioLink(state, {
      actor,
      rawUrl: SYNTHETIC_SPORTSRECRUITS_URL,
      now,
      ids,
    }),
  ).state;
  const hudl = parsePortfolioUrl(SYNTHETIC_HUDL_FILM_URL);
  const profile = parsePortfolioUrl(SYNTHETIC_SPORTSRECRUITS_URL);
  if (!hudl.ok || !profile.ok) {
    throw new Error("Synthetic portfolio URLs failed to parse.");
  }
  return state;
}
