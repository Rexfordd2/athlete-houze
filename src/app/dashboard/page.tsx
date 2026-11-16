import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { AthleteOverviewHome } from "@/components/athlete-houze/AthleteOverviewHome";
import { buildAthleteOverviewModel } from "@/lib/athlete-experience";
import { resolveLandingRedirectForUnprivilegedViewer } from "@/lib/athlete-houze/workspace-context";
import {
  canReviewAutopilotForAthlete,
  canWriteAutopilotForAthlete,
} from "@/app/actions/autopilot-actions";
import { homeShowsSingleFirstAction } from "@/lib/athlete-experience/first-action";
import { loadNextStep } from "@/lib/next-step/load-next-step";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Home shows the one next step from the shared model, so it cannot disagree
 * with Autopilot: both surfaces read `loadNextStep` for the same athlete.
 *
 * A load failure is reported as unavailable data, never as absent data: an
 * athlete with saved work must not be told to start over because a query
 * failed.
 */
export default async function DashboardPage() {
  /*
   * Home is a `journey` surface, which the coach and trainer ceilings withhold
   * on purpose. Rather than showing them Access denied for the workspace root,
   * send them to the first destination their own role can actually open. The
   * scope is not widened to make this work — the redirect is computed from the
   * same authorization the menu uses, so the two agree.
   */
  const landing = await resolveLandingRedirectForUnprivilegedViewer();
  if (landing) redirect(landing);

  const access = await requirePageAthleteAccess({ resource: "journey" });
  const athleteId = access.athleteId;
  if (athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  const ownedAthleteRecord = await getOwnershipStore().findAthleteById(athleteId);

  const [nextStep, canWrite, canReview] = await Promise.all([
    loadNextStep({ athleteId, userId: access.user.id }),
    canWriteAutopilotForAthlete(athleteId).catch(() => false),
    canReviewAutopilotForAthlete(athleteId).catch(() => false),
  ]);

  const overviewModel = buildAthleteOverviewModel({
    athleteDisplayName: ownedAthleteRecord?.displayName ?? "Athlete",
    /*
     * Home's pipeline and readiness panels describe recruiting specifically, so
     * they keep reading the recruiting decision itself. The emphasized step
     * comes from the shared model, which may legitimately choose a purchased
     * obligation or a saved Autopilot action over recruiting.
     */
    primaryAction: nextStep.recruitingAction,
    readyChecklist: nextStep.readyChecklist,
    sessionId: nextStep.sessionId,
    package: nextStep.decisionInput.package ?? null,
    targetStatuses: nextStep.decisionInput.targetStatuses ?? undefined,
    loadError: nextStep.model.loadError,
  });

  return (
    <AthleteOverviewHome
      model={overviewModel}
      nextStep={nextStep.model}
      nextStepAction={nextStep.stepAction}
      serviceCase={nextStep.sprint}
      canWrite={canWrite}
      canReview={canReview}
      singleFirstAction={homeShowsSingleFirstAction({
        recruitingActionKey: nextStep.recruitingAction.actionKey,
        loadError: nextStep.model.loadError,
        awaitingCount: nextStep.model.awaiting.length,
        hasSavedAutopilotAction: Boolean(nextStep.stepAction),
        hasServiceCase: Boolean(nextStep.sprint),
        emphasizedStepId: nextStep.model.step?.id ?? null,
      })}
    />
  );
}
