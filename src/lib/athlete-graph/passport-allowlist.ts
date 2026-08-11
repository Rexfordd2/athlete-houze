import type { AthleteDataVisibility } from "@/db/schema/athlete-graph";
import { canReadVisibility } from "./visibility";

export type ApprovalStatusLike = "draft" | "needs_review" | "approved" | "rejected";

export interface PassportShareCandidate {
  athleteId: string;
  visibility: AthleteDataVisibility;
  approvalStatus: ApprovalStatusLike;
  archivedAt?: Date | null;
  title?: string;
  summary?: string | null;
  id: string;
}

/**
 * Share-safe Passport allowlist: only approved, share_safe_passport,
 * non-archived progressive evidence may leave the private graph.
 * Barriers are never admitted by default.
 */
export function isPassportShareSafe(
  row: Pick<
    PassportShareCandidate,
    "visibility" | "approvalStatus" | "archivedAt"
  >,
): boolean {
  if (row.archivedAt) return false;
  if (row.visibility !== "share_safe_passport") return false;
  if (row.approvalStatus !== "approved") return false;
  return true;
}

export function filterPassportShareSafe<T extends PassportShareCandidate>(
  rows: readonly T[],
  authorizedAthleteId: string,
): T[] {
  return rows.filter(
    (row) =>
      row.athleteId === authorizedAthleteId && isPassportShareSafe(row),
  );
}

/** Passport surfaces must never include raw private observations. */
export function assertObservationExcludedFromPassport(
  visibility: AthleteDataVisibility,
): boolean {
  return !canReadVisibility(visibility, ["share_safe_passport"]);
}

export const PASSPORT_GRAPH_EXCLUSIONS = [
  "athlete_private",
  "athlete_and_guardian",
  "support_team",
  "coach_relevant",
  "operator_only",
] as const satisfies readonly AthleteDataVisibility[];
