import "server-only";

import {
  getOwnedBoardFirstPaintColdSafe,
  OWNED_BOARD_COLD_MAX_NEON_CALLS,
  type OwnedBoardFirstPaintColdSafe,
} from "./owned-board-first-paint-cold";
import type { ClientRecruitingPackage } from "./types";
import type { OwnedBoardColdSummary } from "./load-owned-board-cold-summary";

/**
 * Cold-path Neon budget (Workers ≤3). Kept as the first-paint constant so
 * existing CPU regression tests track the tightened limit.
 */
export const OWNED_BOARD_FIRST_PAINT_MAX_NEON_CALLS =
  OWNED_BOARD_COLD_MAX_NEON_CALLS;

export type OwnedBoardFirstPaint = {
  /** Authorized owner context — server-only; never serialize to clients. */
  access: { userId: string; athleteId: string };
  summary: OwnedBoardColdSummary;
  /** Gated athlete-facing projection safe to return to the client. */
  client: ClientRecruitingPackage;
};

/**
 * Owned Recruiting Board first-paint reader.
 * Delegates to the cold-safe path: no engine sync, no writes, board-only projection.
 */
export async function getOwnedRecruitingBoardFirstPaint(
  sessionId: string,
  options: { surface?: "board" | "drafts" | "plan" } = {},
): Promise<OwnedBoardFirstPaint | null> {
  void options.surface;
  const result: OwnedBoardFirstPaintColdSafe | null =
    await getOwnedBoardFirstPaintColdSafe(sessionId);
  if (!result) return null;
  return {
    access: result.access,
    summary: result.summary,
    client: result.client,
  };
}
