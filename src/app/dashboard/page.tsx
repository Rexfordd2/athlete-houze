import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { AthleteOverviewHome } from "@/components/athlete-houze/AthleteOverviewHome";
import { buildAthleteOverviewModel } from "@/lib/athlete-experience";
import {
  buildReadyToActChecklist,
  decideRecruitingNextAction,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";
import { findLatestSessionIdForAuthenticatedOwner } from "@/lib/auth/authenticated-session-owner";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import { deriveLifecycle, familyNextAction } from "@/lib/launch-fulfillment/lifecycle";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  const athleteId = access.athleteId;
  if (athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  const ownedAthleteRecord = await getOwnershipStore().findAthleteById(athleteId);
  let sessionId: string | null = null;
  try {
    sessionId = await findLatestSessionIdForAuthenticatedOwner(access.user.id);
  } catch {
    sessionId = null;
  }
  const sprintCase = await getProofSprintCaseForAthlete(athleteId).catch(() => null);
  const recruitingAction = decideRecruitingNextAction({ sessionId });
  const readyChecklist = buildReadyToActChecklist({ sessionId });
  const sprintNext = sprintCase
    ? familyNextAction(deriveLifecycle(sprintCase.state))
    : null;
  const overviewModel = buildAthleteOverviewModel({
    athleteDisplayName: ownedAthleteRecord?.displayName ?? "Athlete",
    primaryAction: sprintNext
      ? {
          actionKey: "review_top_programs",
          title: sprintNext.title,
          whyItMatters: sprintNext.reason,
          estimatedEffort: "5 minutes",
          destinationRoute: sprintNext.href,
          ctaLabel: "Continue",
          blocking: false,
        }
      : recruitingAction,
    readyChecklist,
    sessionId,
  });

  return (
    <AthleteOverviewHome
      model={{
        ...overviewModel,
        whenDue: sprintCase?.state.dueAt ?? overviewModel.whenDue,
      }}
    />
  );
}
