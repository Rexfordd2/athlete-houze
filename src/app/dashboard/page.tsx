import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { resolveLandingRedirectForUnprivilegedViewer } from "@/lib/athlete-houze/workspace-context";
import { AthleteOverviewHome } from "@/components/athlete-houze/AthleteOverviewHome";
import { buildAthleteOverviewModel } from "@/lib/athlete-experience";
import {
  buildReadyToActChecklist,
  decideRecruitingNextAction,
  type DecideRecruitingNextActionInput,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { getOwnedRecruitingBoardFirstPaint } from "@/lib/recruiting-board/owned-board-first-paint";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";
import { findLatestSessionIdForAuthenticatedOwner } from "@/lib/auth/authenticated-session-owner";
import { getProofSprintCaseForAthlete } from "@/lib/launch-fulfillment/store";
import { deriveLifecycle, familyNextAction } from "@/lib/launch-fulfillment/lifecycle";

export const dynamic = "force-dynamic";

/**
 * Home is a projection of the same recruiting decision Autopilot renders, so
 * the two cannot disagree. It reads the bounded owner-authorized board
 * snapshot and passes the real board state into the decision — a known session
 * alone is not treated as "board not built".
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

  let sessionId: string | null = null;
  let sessionUnavailable = false;
  try {
    sessionId = await findLatestSessionIdForAuthenticatedOwner(access.user.id);
  } catch {
    sessionUnavailable = true;
  }

  const decisionInput: DecideRecruitingNextActionInput = { sessionId };

  if (sessionId && !sessionUnavailable) {
    try {
      const firstPaint = await getOwnedRecruitingBoardFirstPaint(sessionId);
      if (firstPaint) {
        const client = firstPaint.client;
        decisionInput.status = client.status;
        decisionInput.package = client.package ?? null;
        decisionInput.verifications = client.verifications ?? [];
        decisionInput.verificationProgress = client.verificationProgress ?? null;
        decisionInput.targetStatuses = client.targetStatuses ?? null;
        decisionInput.targetStatusProgress = client.targetStatusProgress ?? null;
        decisionInput.draftCount = client.draftCount ?? null;
        decisionInput.failure = client.failure ?? null;
      } else {
        // The owner's latest session no longer resolves for them. Treat that as
        // unavailable rather than silently recommending a rebuild.
        sessionUnavailable = true;
      }
    } catch {
      sessionUnavailable = true;
    }
  }

  if (sessionUnavailable) {
    decisionInput.sessionUnavailable = true;
  }

  const recruitingAction = decideRecruitingNextAction(decisionInput);
  const readyChecklist = buildReadyToActChecklist(decisionInput);

  const sprintCase = await getProofSprintCaseForAthlete(athleteId).catch(() => null);
  const sprintNext = sprintCase
    ? familyNextAction(deriveLifecycle(sprintCase.state))
    : null;

  /*
   * A purchased Proof Sprint is a real obligation, so it leads only when the
   * recruiting decision is not blocking. It no longer replaces a blocking
   * recruiting action outright.
   */
  const sprintLeads = Boolean(sprintNext) && !recruitingAction.blocking;

  const overviewModel = buildAthleteOverviewModel({
    athleteDisplayName: ownedAthleteRecord?.displayName ?? "Athlete",
    primaryAction:
      sprintLeads && sprintNext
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
    package: decisionInput.package ?? null,
    targetStatuses: decisionInput.targetStatuses ?? undefined,
    loadError: sessionUnavailable
      ? "Your recruiting board could not be loaded. Your saved work is unchanged."
      : null,
  });

  return (
    <AthleteOverviewHome
      model={{
        ...overviewModel,
        whenDue: sprintLeads
          ? (sprintCase?.state.dueAt ?? overviewModel.whenDue)
          : overviewModel.whenDue,
      }}
    />
  );
}
