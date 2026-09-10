/**
 * Consistency check for forms that target the currently selected athlete.
 *
 * The submitted id is never authorization. Authorization still comes from the
 * signed-in user's stored relationship. This only detects that the active
 * athlete changed while the form was open, so a write opened for A cannot
 * land on B.
 */

export const EXPECTED_ATHLETE_CHANGED_MESSAGE =
  "The selected athlete changed while this form was open. Nothing was saved — reload and try again.";

export function expectedAthleteMismatch(
  submittedAthleteId: string | null | undefined,
  authorizedAthleteId: string,
): boolean {
  const submitted = submittedAthleteId?.trim() ?? "";
  if (!submitted) return false;
  return submitted !== authorizedAthleteId;
}
