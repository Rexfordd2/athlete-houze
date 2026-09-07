import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { AutopilotWorkspace } from "@/components/dashboard/AutopilotWorkspace";
import { GeneratePlanButton } from "@/components/dashboard/GeneratePlanButton";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { loadNextStep } from "@/lib/next-step/load-next-step";
import { readRecentCompletedAutopilotActions } from "@/lib/autopilot/read-actions";
import { provenanceCopy } from "@/lib/next-step/plan-provenance";
import {
  canReviewAutopilotForAthlete,
  canWriteAutopilotForAthlete,
} from "@/app/actions/autopilot-actions";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AutopilotPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  let graph: Awaited<ReturnType<typeof getAthleteGraph>> | null = null;
  let nextStep: Awaited<ReturnType<typeof loadNextStep>> | null = null;
  let loadFailed = false;
  try {
    graph = await withDbTimeout(
      getAthleteGraph(db, access.athleteId),
      6_000,
      "Autopilot graph",
    );
    /*
     * Sequenced after the graph so provenance is read for the plan actually
     * shown, rather than for whichever run happens to be newest.
     */
    nextStep = await withDbTimeout(
      loadNextStep({
        athleteId: access.athleteId,
        userId: access.user.id,
        planGeneratedAt: parsePlanTime(graph?.todayPlan?.generatedAt),
      }),
      8_000,
      "Autopilot next step",
    );
  } catch {
    loadFailed = true;
  }

  if (loadFailed) {
    return (
      <AthleteSurfaceState
        kind="server-error"
        title="Autopilot could not load"
        body="This is a temporary problem, not a missing profile. Retry shortly. Empty Autopilot history never sends you through Setup."
      >
        <RetrySurfaceButton />
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Back to Home
        </Link>
      </AthleteSurfaceState>
    );
  }

  const plan = graph?.todayPlan ?? null;
  const planHistory = graph?.planHistory ?? [];
  const weeklyReport = graph?.context.reports.weeklyReports[0];
  const weeklyReportJson = weeklyReport?.reportJson as
    | { approvalStatus?: string; humanReviewRequired?: boolean }
    | undefined;
  const actions = nextStep?.autopilotActions ?? [];
  const recentlyCompleted = await withDbTimeout(
    readRecentCompletedAutopilotActions(access.athleteId),
    4_000,
    "Autopilot completed actions",
  ).catch(() => []);
  /*
   * The emphasized step counts as content. An empty generated-plan history
   * previously replaced this whole surface with "No Autopilot plan yet", which
   * hid a real recruiting next step that Home was showing at the same time.
   */
  const queueFailed = Boolean(nextStep?.model.loadError);
  const hasAnything = Boolean(
    plan ||
      actions.length > 0 ||
      planHistory.length > 0 ||
      nextStep?.model.step ||
      recentlyCompleted.length > 0 ||
      queueFailed,
  );

  const canGenerate = await canWriteAutopilotForAthlete(access.athleteId);
  /*
   * Review authority is intentionally not the athlete themselves, so an
   * athlete never sees approve/reject controls for their own material.
   */
  const canReview = await canReviewAutopilotForAthlete(access.athleteId);

  if (!hasAnything) {
    return (
      <AthleteSurfaceState
        kind="empty"
        title="No Autopilot plan yet"
        body={
          canGenerate
            ? "Generate your first plan from the data already saved on your profile. Nothing is sent to a coach or school — plans stay private and reviewable. An empty plan history does not send you through Setup."
            : "Plans appear here after the first run. Your account can view Autopilot but cannot generate a plan for this athlete. An empty plan history does not send you through Setup."
        }
      >
        {canGenerate ? (
          <GeneratePlanButton label="Generate my first plan" />
        ) : (
          <Link
            href="/dashboard"
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Back to Home
          </Link>
        )}
      </AthleteSurfaceState>
    );
  }

  return (
    <AutopilotWorkspace
      actions={actions}
      plan={plan}
      planHistory={planHistory}
      weeklyReport={{
        summary: plan?.parentSummary ?? weeklyReport?.summary,
        generatedAt: weeklyReport?.createdAt?.toISOString() ?? plan?.generatedAt,
        approvalStatus: weeklyReportJson?.approvalStatus ?? plan?.approvalStatus,
        humanReviewRequired:
          weeklyReportJson?.humanReviewRequired ?? plan?.humanReviewRequired,
      }}
      canGenerate={canGenerate}
      canWrite={canGenerate}
      canReview={canReview}
      nextStep={nextStep?.model ?? null}
      nextStepAction={nextStep?.stepAction ?? null}
      recentlyCompleted={recentlyCompleted}
      provenanceNote={
        nextStep ? provenanceCopy(nextStep.model.provenance) : null
      }
    />
  );
}

/**
 * Plans record `generatedAt` as a string. An unparseable value yields null so
 * provenance falls back to the latest recorded run rather than a bogus bound.
 */
function parsePlanTime(value: string | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
