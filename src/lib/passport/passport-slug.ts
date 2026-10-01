/**
 * `athlete_passports.slug` is globally unique, so a shared constant would make
 * the second real athlete's first draft fail on the unique index. The slug is
 * derived from the athlete's own name plus a stable suffix from their id.
 */
export function passportSlugForAthlete(
  displayName: string,
  athleteId: string,
): string {
  const base = displayName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = athleteId.replace(/[^a-z0-9]/gi, "").slice(-8).toLowerCase();
  return base ? `${base}-${suffix}` : `athlete-${suffix}`;
}
