import type { RecruitingBoardSession } from "./types";
import { DEV_DEMO_ATHLETE_ID_PREFIX } from "./types";

/**
 * Lightweight demo-session guard for public routes.
 * Kept separate from `dev-seed-session` so Worker handlers do not pull the
 * full demo package generator into the cold-start graph.
 */
export function isDevDemoRecruitingSession(
  session: Pick<RecruitingBoardSession, "isDevDemo" | "intake">,
): boolean {
  return (
    session.isDevDemo === true ||
    session.intake.athleteId.startsWith(DEV_DEMO_ATHLETE_ID_PREFIX)
  );
}
