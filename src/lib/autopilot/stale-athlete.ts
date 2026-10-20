import { expectedAthleteMismatch } from "@/lib/auth/expected-athlete";

/**
 * A request that names the athlete its page was showing is stale when that
 * athlete is not the action's athlete or is no longer the caller's active
 * athlete. Requests that name no athlete are decided by authorization alone.
 * Only call this after authorization, so a 409 never reveals another athlete's
 * action.
 */
export function autopilotStaleAthlete(input: {
  expectedAthleteId: string | null | undefined;
  actionAthleteId: string;
  activeAthleteId: string | null | undefined;
}): boolean {
  const expected = input.expectedAthleteId?.trim() ?? "";
  if (!expected) return false;
  if (expectedAthleteMismatch(expected, input.actionAthleteId)) return true;
  const active = input.activeAthleteId?.trim() ?? "";
  return !active || expectedAthleteMismatch(expected, active);
}
