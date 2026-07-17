import "server-only";

import { getOwnershipStore, requireOwnedSessionAccess } from "@/lib/auth";
import {
  gateBoardSummaryForClient,
  loadOwnedBoardSummary,
  type OwnedBoardSummary,
  type OwnedBoardSurface,
} from "./load-owned-board-summary";
import type { ClientRecruitingPackage } from "./types";

/**
 * Documented cold-render Neon HTTP budget for one owned-board first paint:
 * 1 user-by-subject + 1 session→athlete + 1 relationship (authorization),
 * then 1 slim session + 1 bounded Best 25 + 1 bounded proof gaps +
 * 1 bounded latest verifications (board projection).
 */
export const OWNED_BOARD_FIRST_PAINT_MAX_NEON_CALLS = 7;

export type OwnedBoardFirstPaint = {
  /** Authorized owner context — server-only; never serialize to clients. */
  access: { userId: string; athleteId: string };
  summary: OwnedBoardSummary;
  /** Gated athlete-facing projection safe to return to the client. */
  client: ClientRecruitingPackage;
};

/**
 * Workers-safe owned Recruiting Board first-paint reader for cold requests
 * (hard refresh, tab reopen, fresh authenticated context).
 *
 * Guarantees per request:
 * - Clerk identity, internal user, and athlete relationship resolve exactly
 *   once (fail closed on any authorization error; no demo fallback).
 * - Board data comes only from the bounded summary projection — never full
 *   session/package JSON, drafts, weekly-plan detail, Journey, or Passport.
 * - Persisted Best 25 order is returned as stored; nothing is re-ranked.
 * - Optional-data failures degrade honestly instead of failing the paint.
 */
export async function getOwnedRecruitingBoardFirstPaint(
  sessionId: string,
  options: { surface?: OwnedBoardSurface } = {},
): Promise<OwnedBoardFirstPaint | null> {
  const access = await requireOwnedSessionAccess(
    getOwnershipStore(),
    sessionId,
    "read",
  );
  const summary = await loadOwnedBoardSummary(sessionId, options);
  if (!summary) return null;
  return { access, summary, client: gateBoardSummaryForClient(summary) };
}
