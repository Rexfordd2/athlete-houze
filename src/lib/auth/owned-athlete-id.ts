/**
 * Owned athlete ids are UUIDs created at claim time. Intake keys like
 * `web-athlete-*` are anonymous and never grant private access alone.
 */
const OWNED_ATHLETE_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isOwnedAthleteUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && OWNED_ATHLETE_UUID_RE.test(value);
}
