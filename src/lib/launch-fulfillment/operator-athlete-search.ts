import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";

/**
 * Athlete ids are UUIDs. A non-UUID demo id cannot be compared to that column
 * and must be left out of the SQL predicate.
 */
export function sqlExclusionAthleteId(
  candidate: string | null | undefined,
): string | null {
  const trimmed = candidate?.trim() ?? "";
  return isOwnedAthleteUuid(trimmed) ? trimmed : null;
}
