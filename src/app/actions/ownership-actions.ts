"use server";

import { claimAndSaveFootballBoard } from "@/lib/auth/claim-and-save-board";

/**
 * Thin server-action wrapper kept for unit tests and any legacy callers.
 * Production Save Board UI posts to `/api/ownership/claim-save`.
 */
export async function claimAndSaveFootballBoardAction(raw: unknown) {
  return claimAndSaveFootballBoard(raw);
}
