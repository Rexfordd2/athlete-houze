import "server-only";

import {
  getOwnershipStore,
  getCurrentInternalUser,
  resolveAuthenticatedBoardOwner,
} from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/get-session-store";
import {
  buildSessionResumeSummary,
  isSessionResumable,
} from "@/lib/recruiting-board/session-resume";
import type { RecruitingBoardSession } from "@/lib/recruiting-board/types";
import { studioDraftsHref } from "./studio-href";

export interface StudioSessionChoice {
  sessionId: string;
  createdDateLabel: string;
  status: string;
  position: string;
  desiredLevelsLabel: string;
  href: string;
}

function dedupeSessions(
  sessions: readonly RecruitingBoardSession[],
): RecruitingBoardSession[] {
  const seen = new Set<string>();
  const unique: RecruitingBoardSession[] = [];
  for (const session of sessions) {
    if (seen.has(session.id)) continue;
    seen.add(session.id);
    unique.push(session);
  }
  return unique;
}

/**
 * Authorized recruiting sessions the signed-in viewer may open in Studio.
 *
 * Zero, one, and many are distinct answers. Callers must not pick an arbitrary
 * first session when more than one is authorized.
 */
export async function listAuthorizedStudioSessions(input?: {
  targetId?: string | null;
}): Promise<StudioSessionChoice[]> {
  const store = getOwnershipStore();
  const user = await getCurrentInternalUser(store);
  if (!user) {
    throw new AuthenticationRequiredError();
  }

  const sessionStore = getRecruitingSessionStore();
  const ownedByUser = await sessionStore.listRecentSessions({
    authenticatedOwnerUserId: user.id,
    limit: 20,
  });

  let ownedByAthlete: RecruitingBoardSession[] = [];
  let activeAthleteId: string | null = null;
  try {
    const owner = await resolveAuthenticatedBoardOwner();
    activeAthleteId = owner?.athleteId ?? null;
    if (owner?.athleteId) {
      ownedByAthlete = await sessionStore.listRecentSessions({
        athleteId: owner.athleteId,
        limit: 20,
      });
    }
  } catch {
    ownedByAthlete = [];
  }

  const merged = dedupeSessions([...ownedByUser, ...ownedByAthlete]).filter(
    (session) =>
      isSessionResumable(session) &&
      (!activeAthleteId ||
        !isOwnedAthleteUuid(session.intake.athleteId) ||
        session.intake.athleteId === activeAthleteId),
  );

  return merged.map((session) => {
    const summary = buildSessionResumeSummary(session);
    return {
      sessionId: session.id,
      createdDateLabel: summary.createdDateLabel,
      status: session.status,
      position: summary.position,
      desiredLevelsLabel: summary.desiredLevelsLabel,
      href: studioDraftsHref({
        sessionId: session.id,
        targetId: input?.targetId,
      }),
    };
  });
}
