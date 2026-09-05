import Link from "next/link";
import { db, withDbTimeout } from "@/db/client";
import { getTodaysActionsForAthlete } from "@/app/actions/autopilot-actions";
import { AutopilotPlanHistory } from "@/components/dashboard/AutopilotPlanHistory";
import { AutopilotPlanPanel } from "@/components/dashboard/AutopilotPlanPanel";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { TodaysAutopilotActions } from "@/components/dashboard/TodaysAutopilotActions";
import { WeeklyReportPreview } from "@/components/dashboard/WeeklyReportPreview";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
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

  if (!hasAnything) {
    return (
      <AthleteSurfaceState
        kind="empty"
        title="No Autopilot plan yet"
        body="Your athlete profile is ready. Plans and actions appear here after the first weekly run. This empty module does not send you through Setup."
      >
        <Link
          href="/dashboard/recruiting-fitmap"
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open Recruiting FitMap
        </Link>
      </AthleteSurfaceState>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden">
      <TodaysAutopilotActions actions={actions} />
      <AutopilotPlanPanel plan={plan} />
      <WeeklyReportPreview
        summary={plan?.parentSummary ?? weeklyReport?.summary}
        generatedAt={weeklyReport?.createdAt?.toISOString() ?? plan?.generatedAt}
        approvalStatus={weeklyReportJson?.approvalStatus ?? plan?.approvalStatus}
        humanReviewRequired={
          weeklyReportJson?.humanReviewRequired ?? plan?.humanReviewRequired
        }
      />
      <AutopilotPlanHistory plans={planHistory} />
    </div>
  );
}
