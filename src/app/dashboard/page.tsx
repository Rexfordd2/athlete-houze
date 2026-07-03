import { db } from "@/db/client";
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
import { OrchestrationPanel } from "@/components/dashboard/OrchestrationPanel";
import { WeeklyAutopilotReview } from "@/components/dashboard/WeeklyAutopilotReview";
import { NotificationDrafts } from "@/components/dashboard/NotificationDrafts";
import { getTodaysActionsForAthlete } from "@/app/actions/autopilot-actions";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { getReviewQueue } from "@/lib/reviews/get-review-queue";
import { getLatestOrchestration } from "@/lib/orchestration";
import { getPassportReadinessSummary } from "@/lib/passport";
import { getPilotProofSummary } from "@/lib/pilot-proof";
import { getGtmProofSummary } from "@/lib/gtm-proof";
import { getDemoReadinessSummary } from "@/lib/demo";
import { getDeploymentReadiness } from "@/lib/deployment";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const deployment = getDeploymentReadiness();
  const [graph, actions, reviewQueue, orchestration, passportSummary, pilotProofSummary, gtmProofSummary, demoSummary] =
    await Promise.all([
    getAthleteGraph(db, DEMO_ATHLETE_ID),
    getTodaysActionsForAthlete(DEMO_ATHLETE_ID),
    getReviewQueue(db, DEMO_ATHLETE_ID),
    getLatestOrchestration(db, DEMO_ATHLETE_ID),
    getPassportReadinessSummary(db, DEMO_ATHLETE_ID),
    getPilotProofSummary(db),
    getGtmProofSummary(db),
    getDemoReadinessSummary(db),
  ]);

  const { context, momentum, todayPlan, planHistory } = graph;
  const plan = todayPlan;
  const profile = context.profile;
  const athlete = context.athlete;
  const weeklyReport = context.reports.weeklyReports[0];
  const weeklyReportJson = weeklyReport?.reportJson as
    | { approvalStatus?: string; humanReviewRequired?: boolean }
    | undefined;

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
            AI Growth Staff operating the engine — train, prove, become recruiting-ready.
          </p>
        </div>
        <DashboardActions mutationsEnabled={deployment.demoMutationsEnabled} />
      </div>

      <Link href="/dashboard/passport">
        <GlassPanel className="transition hover:border-gold/30">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
                Athlete Passport
              </p>
              <p className="mt-1 text-sm text-white">
                {passportSummary
                  ? `Readiness ${passportSummary.readinessScore} · ${passportSummary.status.replace("_", " ")}`
                  : "Build verified profile + momentum proof"}
              </p>
            </div>
            <span className="font-hud text-sm text-electric">Open →</span>
          </div>
        </GlassPanel>
      </Link>

      {pilotProofSummary ? (
        <Link href="/dashboard/pilot-proof">
          <GlassPanel className="transition hover:border-gold/30">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
                  Pilot Proof Wedge
                </p>
                <p className="mt-1 text-sm text-white">
                  {pilotProofSummary.cohortName} · {pilotProofSummary.wedgeStage}
                </p>
              </div>
              <span className="font-hud text-sm text-electric">Open →</span>
            </div>
          </GlassPanel>
        </Link>
      ) : null}

      {gtmProofSummary ? (
        <Link href="/dashboard/gtm-proof">
          <GlassPanel className="transition hover:border-gold/30">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
                  GTM Proof
                </p>
                <p className="mt-1 text-sm text-white">
                  {gtmProofSummary.interviewsCount} interviews · {gtmProofSummary.pipelineStage}
                </p>
              </div>
              <span className="font-hud text-sm text-electric">Open →</span>
            </div>
          </GlassPanel>
        </Link>
      ) : null}

      <Link href="/dashboard/deployment">
        <GlassPanel className="transition hover:border-gold/30">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
                Deployment Readiness
              </p>
              <p className="mt-1 text-sm text-white">
                {deployment.blockers.length > 0
                  ? `${deployment.blockers.length} blocker(s) · ${deployment.environmentMode}`
                  : deployment.warnings.length > 0
                    ? `${deployment.warnings.length} warning(s) · ${deployment.environmentMode}`
                    : `Ready · ${deployment.environmentMode}`}
              </p>
            </div>
            <span className="font-hud text-sm text-electric">Open →</span>
          </div>
        </GlassPanel>
      </Link>

      <Link href="/dashboard/demo">
        <GlassPanel className="transition hover:border-gold/30">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
                Founder Demo
              </p>
              <p className="mt-1 text-sm text-white">
                {demoSummary
                  ? `Readiness ${demoSummary.readinessScore} · ${demoSummary.status.replace("_", " ")}`
                  : "Prepare demo walkthrough and readiness checks"}
              </p>
            </div>
            <span className="font-hud text-sm text-electric">Open →</span>
          </div>
        </GlassPanel>
      </Link>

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

      <TodaysAutopilotActions
        actions={actions}
        mutationsEnabled={deployment.demoMutationsEnabled}
      />

      <section className="grid gap-4 lg:grid-cols-3">
        <OrchestrationPanel
          latestRun={orchestration.latestRun}
          mutationsEnabled={deployment.demoMutationsEnabled}
        />
        <WeeklyAutopilotReview review={orchestration.weeklyReview} />
        <NotificationDrafts drafts={orchestration.notificationDrafts} />
      </section>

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
          approvalStatus={
            weeklyReportJson?.approvalStatus ?? plan?.approvalStatus
          }
          humanReviewRequired={
            weeklyReportJson?.humanReviewRequired ?? plan?.humanReviewRequired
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
