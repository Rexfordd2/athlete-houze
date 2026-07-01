import { db } from "@/db/client";
import { generateAutopilotPlanAction } from "@/app/actions/generate-autopilot-plan";
import { AgentRunsList } from "@/components/dashboard/AgentRunsList";
import { AthleteGraphSummary } from "@/components/dashboard/AthleteGraphSummary";
import { AutopilotPlanHistory } from "@/components/dashboard/AutopilotPlanHistory";
import { AutopilotPlanPanel } from "@/components/dashboard/AutopilotPlanPanel";
import { DashboardActions } from "@/components/dashboard/DashboardActions";
import { MomentumGauge } from "@/components/dashboard/MomentumGauge";
import { TodayMissionCard } from "@/components/dashboard/TodayMissionCard";
import { WeeklyReportPreview } from "@/components/dashboard/WeeklyReportPreview";
import { AlumniImpactUnlockPanel } from "@/components/dashboard/AlumniImpactUnlock";
import { ParentReviewQueue } from "@/components/dashboard/ParentReviewQueue";
import { TodaysAutopilotActions } from "@/components/dashboard/TodaysAutopilotActions";
import { getTodaysActionsForAthlete } from "@/app/actions/autopilot-actions";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { createActionsFromPlan } from "@/lib/autopilot/create-actions-from-plan";
import { getReviewQueue } from "@/lib/autopilot/review-queue";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  let graph = await getAthleteGraph(db, DEMO_ATHLETE_ID);

  if (!graph.todayPlan) {
    const result = await generateAutopilotPlanAction(DEMO_ATHLETE_ID);
    if (result.success) {
      graph = await getAthleteGraph(db, DEMO_ATHLETE_ID);
    }
  }

  const [initialActions, reviewQueue] = await Promise.all([
    getTodaysActionsForAthlete(DEMO_ATHLETE_ID),
    getReviewQueue(db, DEMO_ATHLETE_ID),
  ]);
  let actions = initialActions;

  if (actions.length === 0 && graph.todayPlan) {
    const todayRow = graph.planHistory.find(
      (p) => p.planDate.toDateString() === new Date().toDateString(),
    );
    if (todayRow) {
      await createActionsFromPlan(db, DEMO_ATHLETE_ID, todayRow.id, todayRow.plan, {
        includeRecovery: graph.todayPlan.focus.toLowerCase().includes("performance"),
      });
      actions = await getTodaysActionsForAthlete(DEMO_ATHLETE_ID);
    }
  }

  const { context, momentum, todayPlan, planHistory } = graph;
  const plan = todayPlan;
  const profile = context.profile;
  const athlete = context.athlete;
  const weeklyReport = context.reports.weeklyReports[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Momentum Dashboard
          </p>
          <h2 className="mt-1 font-display text-3xl text-white">
            {athlete?.displayName ?? "Demo Athlete"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            AI Growth Staff operating the engine — train, capture, recruit, unlock.
          </p>
        </div>
        <DashboardActions />
      </div>

      <section className="glass-hud rounded-sm p-6">
        <p className="mb-6 font-hud text-xs uppercase tracking-[0.2em] text-muted">
          Five Momentum Gauges
        </p>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-5">
          <MomentumGauge label="Performance" momentum={momentum.performance} />
          <MomentumGauge
            label="Content"
            momentum={momentum.content}
            accent="electric"
          />
          <MomentumGauge
            label="Audience"
            momentum={momentum.audience}
            accent="emerald"
          />
          <MomentumGauge label="Recruiting" momentum={momentum.recruiting} />
          <MomentumGauge
            label="Opportunity"
            momentum={momentum.opportunity}
            accent="electric"
          />
        </div>
      </section>

      <TodaysAutopilotActions actions={actions} />

      <section className="grid gap-4 lg:grid-cols-2">
        <AlumniImpactUnlockPanel
          unlock={plan?.opportunityMission.alumniImpactUnlock}
          fundName={context.brandOpportunity.alumniFunds[0]?.fundName}
        />
        <ParentReviewQueue items={reviewQueue} />
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <TodayMissionCard
          title="Today's Training Mission"
          body={plan?.trainingMission.whatToTrain ?? momentum.performance.nextBestAction}
          why={plan?.trainingMission.whyItMatters ?? momentum.performance.explanation}
        />
        <TodayMissionCard
          title="Today's Content Capture"
          body={plan?.contentMission.whatToCapture ?? momentum.content.nextBestAction}
          why={
            plan
              ? `Hook: ${plan.contentMission.hook} · ${plan.contentMission.cameraAngle}`
              : momentum.content.explanation
          }
        />
        <TodayMissionCard
          title="Recruiting Next Action"
          body={
            plan?.recruitingMission.messageDraft ??
            momentum.recruiting.nextBestAction
          }
          why={plan?.recruitingMission.schoolFitReason}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <TodayMissionCard
          title="Sponsor / Alumni Unlock"
          body={
            plan?.opportunityMission.currentUnlockCondition ??
            context.topOpportunityUnlock ??
            momentum.opportunity.nextBestAction
          }
          why={plan?.opportunityMission.sponsorOrAlumniFit}
        />
        <WeeklyReportPreview
          summary={plan?.parentSummary ?? weeklyReport?.summary}
          generatedAt={
            weeklyReport?.createdAt?.toISOString() ?? plan?.generatedAt
          }
        />
      </section>

      <AutopilotPlanPanel plan={plan} />

      <AutopilotPlanHistory plans={planHistory} />

      <section className="grid gap-4 lg:grid-cols-2">
        {profile && athlete ? (
          <AthleteGraphSummary
            displayName={athlete.displayName}
            gradYear={athlete.gradYear}
            archetype={profile.archetype}
            brandLane={profile.brandLane}
            strengths={profile.strengths}
            weaknesses={profile.weaknesses}
            targetSchools={context.targetSchoolNames}
            momentumSignals={[
              ...momentum.performance.topSignals,
              ...momentum.recruiting.topSignals,
            ]}
          />
        ) : null}
        <AgentRunsList runs={context.agents.recentRuns} />
      </section>
    </div>
  );
}
