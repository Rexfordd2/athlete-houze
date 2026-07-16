import "server-only";

import { syncExternalEngineSessionIfNeeded } from "@/lib/recruiting-board/sync-external-engine-session";
import { loadSession } from "@/lib/recruiting-board/session-store";
import type { RecruitingBoardSession } from "@/lib/recruiting-board/types";
import type { ExternalRecruitingEngineClient } from "@/lib/recruiting-board/recruiting-engine-adapter";

export type ResolvePublicGamePlanSessionOptions = {
  /** Test seam — do not pass from production route handlers. */
  client?: ExternalRecruitingEngineClient;
  now?: Date;
  /** When false, never contact the external engine (default true for building only). */
  allowEngineSync?: boolean;
};

function isBuildingStatus(status: RecruitingBoardSession["status"]): boolean {
  return status === "pending" || status === "running";
}

/**
 * Resolve a recruiting session for the public football game-plan projection.
 *
 * Contract:
 * - Always loads the session shell once.
 * - Contacts the external engine at most once, and only while the session is
 *   still building under external mode.
 * - Terminal sessions (completed / failed) never trigger engine I/O.
 * - Does not build a full Best 25, read local engine files, or invent schools.
 */
export async function resolvePublicGamePlanSession(
  sessionId: string,
  options: ResolvePublicGamePlanSessionOptions = {},
): Promise<RecruitingBoardSession | null> {
  const allowEngineSync = options.allowEngineSync !== false;
  const session = await loadSession(sessionId);
  if (!session) return null;

  if (
    !allowEngineSync ||
    !isBuildingStatus(session.status) ||
    session.engineMode !== "external"
  ) {
    return session;
  }

  const synced = await syncExternalEngineSessionIfNeeded(sessionId, {
    client: options.client,
    now: options.now,
  });
  return synced ?? session;
}
