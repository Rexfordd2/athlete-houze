/**
 * The Recruiting Board matcher and its Best 25 are built from football
 * program data only. Other sports must not receive a board, because its
 * programs would read as validated matches for a sport they were never
 * matched against.
 */
export const RECRUITING_BOARD_SPORT = "football";

export const RECRUITING_BOARD_SPORT_UNSUPPORTED_MESSAGE =
  "The Recruiting Board builds football boards only. This athlete's sport is not supported yet, so no board or Best 25 was created.";

/** A missing sport is treated as football, the only sport older profiles could hold. */
export function recruitingBoardSupportsSport(sport: string | null | undefined): boolean {
  const code = sport?.trim().toLowerCase() || RECRUITING_BOARD_SPORT;
  return code === RECRUITING_BOARD_SPORT;
}
