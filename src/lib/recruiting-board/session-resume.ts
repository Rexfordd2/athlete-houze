import "server-only";

import { labelsForValues } from "./intake-wizard";
import { DESIRED_LEVEL_OPTIONS } from "./intake-schema";
import { isDevDemoRecruitingSession } from "./dev-seed-session";
import { gatePackageForClient } from "./safety-gates";
import type { RecruitingBoardSession, SessionResumeSummary } from "./types";

export type { SessionResumeSummary };

export const RECENT_SESSION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export function formatSessionCreatedDate(createdAt: string): string {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) {
    return "Date not available";
  }

  return new Date(created).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function isSessionResumable(
  session: RecruitingBoardSession,
  now = Date.now(),
): boolean {
  const updated = Date.parse(session.updatedAt);
  if (Number.isNaN(updated)) {
    return false;
  }
  return now - updated <= RECENT_SESSION_MAX_AGE_MS;
}

export function buildSessionResumeSummary(
  session: RecruitingBoardSession,
  now = new Date(),
): SessionResumeSummary {
  if (!Number.isFinite(now.getTime())) {
    throw new Error("Resume time is not a valid date.");
  }
  const clientPackage = gatePackageForClient(
    session.id,
    session.status,
    session.stage,
    session.package,
    session.verifications,
    session.error,
    session.weeklyTracker,
    session.targetStatuses,
    isDevDemoRecruitingSession(session),
  );

  const sessionQuery = `session=${encodeURIComponent(session.id)}`;
  const isCompleted =
    session.status === "completed" || session.status === "completed_empty";
  const desiredLevelLabels = labelsForValues(
    DESIRED_LEVEL_OPTIONS,
    session.intake.desiredLevels,
  );

  return {
    sessionId: session.id,
    createdAt: session.createdAt,
    createdDateLabel: formatSessionCreatedDate(session.createdAt),
    status: session.status,
    isDevDemo: isDevDemoRecruitingSession(session),
    position: session.intake.position || "Not listed",
    desiredLevelsLabel:
      desiredLevelLabels.length > 0 ? desiredLevelLabels.join(", ") : "Not listed",
    verifiedCount: clientPackage.verificationProgress.verified,
    draftReadyCount: clientPackage.targetStatusProgress.draftReady,
    followUpNeededCount: clientPackage.targetStatusProgress.followUpNeeded,
    boardHref: `/dashboard/recruiting-board/board?${sessionQuery}`,
    planHref: `/dashboard/recruiting-board/plan?${sessionQuery}`,
    buildHref: `/dashboard/recruiting-board?${sessionQuery}`,
    canOpenPlan: isCompleted,
  };
}
