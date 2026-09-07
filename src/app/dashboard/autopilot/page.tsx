import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { getTodaysActionsForAthlete } from "@/app/actions/autopilot-actions";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { AutopilotWorkspace } from "@/components/dashboard/AutopilotWorkspace";
import { GeneratePlanButton } from "@/components/dashboard/GeneratePlanButton";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { getAIProviderConfig } from "@/lib/ai/provider";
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
  let actions: Awaited<ReturnType<typeof getTodaysActionsForAthlete>> = [];
  let loadFailed = false;
  try {
    const [graphResult, actionResult] = await Promise.all([
      withDbTimeout(getAthleteGraph(db, access.athleteId), 6_000, "Autopilot graph"),
      withDbTimeout(
        getTodaysActionsForAthlete(access.athleteId),
        6_000,
        "Autopilot actions",
      ),
    ]);
    graph = graphResult;
    actions = actionResult;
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
  const hasAnything = Boolean(plan || actions.length > 0 || planHistory.length > 0);

  const canGenerate = await canWriteAutopilotForAthlete(access.athleteId);
  /*
   * Review authority is intentionally not the athlete themselves, so an
   * athlete never sees approve/reject controls for their own material.
   */
  const canReview = await canReviewAutopilotForAthlete(access.athleteId);

  /*
   * With no AI provider configured the plan is produced by fixed rules over
   * saved data. Say so rather than implying a model wrote it.
   */
  const recommendationSource =
    getAIProviderConfig().activeProvider === "mock"
      ? ("deterministic_rules" as const)
      : ("ai_model" as const);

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
      canReview={canReview}
      recommendationSource={recommendationSource}
    />
  );
}
