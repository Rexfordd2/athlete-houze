import { db, withDbTimeout } from "@/db/client";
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
import { AthleteOverviewHome } from "@/components/athlete-houze/AthleteOverviewHome";
import { getTodaysActionsForAthlete } from "@/app/actions/autopilot-actions";
import { getAthleteGraph } from "@/lib/athlete-graph/get-athlete-graph";
import { getReviewQueue } from "@/lib/reviews/get-review-queue";
import { getLatestOrchestration } from "@/lib/orchestration";
import { getPassportReadinessSummary } from "@/lib/passport";
import { getDeploymentReadiness } from "@/lib/deployment";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { buildAthleteOverviewModel } from "@/lib/athlete-experience";
import {
  buildReadyToActChecklist,
  decideRecruitingNextAction,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { loadJourneyOverview } from "@/lib/athlete-journey";
import { loadSupportTeamOverview } from "@/lib/support-team/load-overview";
import { journeyDomainLabel } from "@/lib/athlete-journey/domains";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { getOwnershipStore } from "@/lib/auth";
import { isOperatorUiEnabled } from "@/lib/dev/mvp-guards";

export const dynamic = "force-dynamic";

async function safeLoad<T>(label: string, fn: () => Promise<T>): Promise<{
  value: T | null;
  error: string | null;
}> {
  try {
    return {
      value: await withDbTimeout(fn(), 6_000, label),
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { value: null, error: `${label}: ${message.slice(0, 120)}` };
  }
}

export default async function DashboardPage() {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  const athleteId = access.athleteId;
  // Explicitly never use shared demo ownership for authenticated dashboards.
  if (athleteId === DEMO_ATHLETE_ID) {
    const { redirect } = await import("next/navigation");
    redirect("/dashboard/setup");
  }

  const ownedAthleteRecord = await getOwnershipStore().findAthleteById(athleteId);
  const deployment = getDeploymentReadiness();
  const loadErrors: string[] = [];

  const graphResult = await safeLoad("Athlete Graph", () =>
    getAthleteGraph(db, athleteId),
  );
  if (graphResult.error) loadErrors.push(graphResult.error);

  const showOperatorTools = isOperatorUiEnabled();

  const [
    actionsResult,
    reviewQueueResult,
    orchestrationResult,
    passportResult,
    journeyResult,
    supportResult,
  ] = await Promise.all([
    safeLoad("Autopilot actions", () => getTodaysActionsForAthlete(athleteId)),
    safeLoad("Review queue", () => getReviewQueue(db, athleteId)),
    safeLoad("Orchestration", () => getLatestOrchestration(db, athleteId)),
    safeLoad("Passport", () => getPassportReadinessSummary(db, athleteId)),
    safeLoad("Journey", () =>
      loadJourneyOverview(
        db,
        {
          authorizedAthleteId: athleteId,
          audience: "athlete_self",
          actorLabel: "dashboard:overview",
        },
        { filmStatus: null, board: { interpretingCommitment: true } },
      ),
    ),
    safeLoad("Support team", () =>
      loadSupportTeamOverview({
        athleteId,
        athleteDisplayName: ownedAthleteRecord?.displayName ?? "Athlete",
        principal: { kind: "athlete", athleteId },
      }),
    ),
  ]);

  // Founder/operator summaries stay out of the athlete-critical import graph
  // when operator UI is disabled (preview default).
  const [pilotResult, gtmResult, demoResult] = showOperatorTools
    ? await Promise.all([
        safeLoad("Pilot proof", async () => {
          const { getPilotProofSummary } = await import("@/lib/pilot-proof");
          return getPilotProofSummary(db);
        }),
        safeLoad("GTM proof", async () => {
          const { getGtmProofSummary } = await import("@/lib/gtm-proof");
          return getGtmProofSummary(db);
        }),
        safeLoad("Demo readiness", async () => {
          const { getDemoReadinessSummary } = await import("@/lib/demo");
          return getDemoReadinessSummary(db);
        }),
      ])
    : [
        { value: null, error: null },
        { value: null, error: null },
        { value: null, error: null },
      ];

  for (const r of [
    actionsResult,
    reviewQueueResult,
    orchestrationResult,
    passportResult,
    pilotResult,
    gtmResult,
    demoResult,
    journeyResult,
    supportResult,
  ]) {
    if (r.error) loadErrors.push(r.error);
  }

  const graph = graphResult.value;
  const actions = actionsResult.value ?? [];
  const reviewQueue = reviewQueueResult.value ?? [];
  const orchestration = orchestrationResult.value ?? {
    latestRun: null,
    weeklyReview: null,
    notificationDrafts: [],
  };
  const passportSummary = passportResult.value;
  const pilotProofSummary = pilotResult.value;
  const gtmProofSummary = gtmResult.value;
  const demoSummary = demoResult.value;
  const journey = journeyResult.value;
  const support = supportResult.value;

  const context = graph?.context;
  const momentum = graph?.momentum;
  const plan = graph?.todayPlan;
  const planHistory = graph?.planHistory ?? [];
  const profile = context?.profile;
  const athlete = context?.athlete;
  const weeklyReport = context?.reports.weeklyReports[0];
  const weeklyReportJson = weeklyReport?.reportJson as
    | { approvalStatus?: string; humanReviewRequired?: boolean }
    | undefined;

  const primaryAction = decideRecruitingNextAction({
    sessionId: null,
  });
  const readyChecklist = buildReadyToActChecklist({
    sessionId: null,
  });

  const journeyChanges =
    (journey?.decisions ?? [])
      .filter((d) => d.whatChanged !== "no_change")
      .slice(0, 3)
      .map((d) => ({
        id: d.decisionId,
        summary: d.whatChanged,
        domainLabel: journeyDomainLabel(d.domain),
        reviewAt: d.reviewDate,
      })) ?? [];

  const overviewModel = buildAthleteOverviewModel({
    athleteDisplayName: athlete?.displayName ?? "Athlete",
    primaryAction,
    readyChecklist,
    sessionId: null,
    passportLabel: passportSummary
      ? `Readiness ${passportSummary.readinessScore} · ${passportSummary.status.replace(/_/g, " ")}`
      : "Build verified profile + momentum proof",
    journeyChanges,
    supportRequests:
      support?.openRequests.map((r) => ({
        id: r.id,
        kind: r.kind,
        dueAt: r.dueAt,
      })) ?? [],
    loadError: loadErrors.length > 0 ? loadErrors[0] : null,
  });

  return (
    <div className="space-y-8 overflow-x-hidden">
      <AthleteOverviewHome model={overviewModel} />

      {showOperatorTools ? (
      <details className="group rounded-sm border border-white/10 bg-black/20 open:bg-black/30">
        <summary className="cursor-pointer list-none px-4 py-3 font-hud text-xs uppercase tracking-[0.2em] text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 [&::-webkit-details-marker]:hidden">
          <span className="text-gold">Operator tools</span>
          <span className="ml-2 normal-case tracking-normal text-muted">
            — Command Center, autopilot, GTM (founder)
          </span>
        </summary>

        <div className="space-y-8 border-t border-white/10 px-4 py-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
                Command Center
              </p>
              <h2 className="mt-1 font-display text-2xl text-white">
                {athlete?.displayName ?? "Athlete"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                Athlete Graph · Momentum Scores · Autopilot Plan — operator view.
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
                      {gtmProofSummary.interviewsCount} interviews ·{" "}
                      {gtmProofSummary.pipelineStage}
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

          {momentum ? (
            <section className="glass-hud rounded-sm p-6">
              <p className="mb-6 font-hud text-xs uppercase tracking-[0.2em] text-muted">
                Momentum Scores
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
          ) : (
            <div role="status" className="glass-hud hud-bracket rounded-sm p-4 sm:p-6">
              <p className="text-sm text-muted">
                Momentum scores unavailable right now. Profile and recruiting links above
                still work.
              </p>
            </div>
          )}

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
              fundName={context?.brandOpportunity.alumniFunds[0]?.fundName}
            />
            <ParentReviewQueue items={reviewQueue} />
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <TodayMissionCard
              title="Today's Training Mission"
              body={
                plan?.trainingMission.whatToTrain ??
                momentum?.performance.nextBestAction ??
                "No training mission yet. Open Recruiting Board or log a session when you are ready."
              }
              why={
                plan?.trainingMission.whyItMatters ??
                momentum?.performance.explanation
              }
            />
            <TodayMissionCard
              title="Today's Content Capture"
              body={
                plan?.contentMission.whatToCapture ??
                momentum?.content.nextBestAction ??
                "No content capture planned yet. Capture public film or a highlight when you have something shareable."
              }
              why={
                plan
                  ? `Hook: ${plan.contentMission.hook} · ${plan.contentMission.cameraAngle}`
                  : momentum?.content.explanation
              }
            />
            <TodayMissionCard
              title="Recruiting Next Action"
              body={
                plan?.recruitingMission.messageDraft ??
                momentum?.recruiting.nextBestAction ??
                "Open Recruiting Board"
              }
              why={plan?.recruitingMission.schoolFitReason}
            />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <TodayMissionCard
              title="Sponsor / Alumni Unlock"
              body={
                plan?.opportunityMission.currentUnlockCondition ??
                context?.topOpportunityUnlock ??
                momentum?.opportunity.nextBestAction ??
                "Keep logging training and results — sponsor and alumni unlocks appear once there is enough evidence to justify one."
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
                targetSchools={context?.targetSchoolNames ?? []}
                momentumSignals={[
                  ...(momentum?.performance.topSignals ?? []),
                  ...(momentum?.recruiting.topSignals ?? []),
                ]}
              />
            ) : null}
            <AgentRunsList runs={context?.agents.recentRuns ?? []} />
          </section>
        </div>
      </details>
      ) : null}
    </div>
  );
}
