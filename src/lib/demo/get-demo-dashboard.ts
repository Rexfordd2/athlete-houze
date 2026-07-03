import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  athletes,
  autopilotActions,
  autopilotPlans,
  demoFeedbackNotes,
  demoReadinessChecks,
  demoSessions,
  demoWalkthroughSteps,
  athleteGraphSnapshots,
  athletePassports,
  passportProofCards,
  passportShareLinks,
} from "@/db/schema";
import { DEMO_ATHLETE_ID, DEMO_ATHLETE_SLUG } from "@/lib/constants";
import { getLatestOrchestration } from "@/lib/orchestration";
import { getGtmProofSummary } from "@/lib/gtm-proof";
import { getPilotProofSummary } from "@/lib/pilot-proof";
import { getDemoRouteMap, resolveShareRoutePath } from "./demo-route-map";
import { getDemoScript } from "./get-demo-script";
import type {
  DemoDashboard,
  SafeDemoFeedbackNote,
  SafeDemoReadinessCheck,
  SafeDemoSession,
  SafeDemoWalkthroughStep,
} from "./types";
import { DEFAULT_DEMO_SESSION_KEY } from "./types";

export interface GetDemoDashboardInput {
  sessionKey?: string;
}

function toSafeSession(
  row: typeof demoSessions.$inferSelect,
): SafeDemoSession {
  return {
    id: row.id,
    sessionKey: row.sessionKey,
    title: row.title,
    audience: row.audience,
    status: row.status,
    demoAthleteId: row.demoAthleteId,
    activeStepKey: row.activeStepKey,
    readinessScore: row.readinessScore,
    readinessBreakdown: (row.readinessBreakdown as Record<string, unknown>) ?? {},
  };
}

function toSafeCheck(
  row: typeof demoReadinessChecks.$inferSelect,
): SafeDemoReadinessCheck {
  return {
    checkKey: row.checkKey,
    category: row.category,
    title: row.title,
    status: row.status,
    details: row.details,
    routePath: row.routePath,
  };
}

function toSafeStep(
  row: typeof demoWalkthroughSteps.$inferSelect,
): SafeDemoWalkthroughStep {
  return {
    id: row.id,
    stepKey: row.stepKey,
    stepOrder: row.stepOrder,
    title: row.title,
    routePath: row.routePath,
    audiencePitch: row.audiencePitch,
    operatorNotes: row.operatorNotes,
    expectedState: (row.expectedState as Record<string, unknown>) ?? {},
    status: row.status,
  };
}

function toSafeFeedback(
  row: typeof demoFeedbackNotes.$inferSelect,
): SafeDemoFeedbackNote {
  return {
    id: row.id,
    audience: row.audience,
    sentiment: row.sentiment,
    note: row.note,
    followUpNeeded: row.followUpNeeded,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getDemoDashboard(
  db: DbClient,
  input: GetDemoDashboardInput = {},
): Promise<DemoDashboard> {
  const sessionKey = input.sessionKey ?? DEFAULT_DEMO_SESSION_KEY;

  const [sessionRow] = await db
    .select()
    .from(demoSessions)
    .where(eq(demoSessions.sessionKey, sessionKey))
    .limit(1);

  const athleteId = sessionRow?.demoAthleteId ?? DEMO_ATHLETE_ID;
  const audience = sessionRow?.audience ?? "general";

  const [
    athleteRow,
    graphSnapshot,
    planRow,
    actionRow,
    passportRow,
    orchestration,
    pilotSummary,
    gtmSummary,
    checkRows,
    stepRows,
    feedbackRows,
  ] = await Promise.all([
    db
      .select({
        id: athletes.id,
        displayName: athletes.displayName,
        gradYear: athletes.gradYear,
      })
      .from(athletes)
      .where(eq(athletes.id, athleteId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({ id: athleteGraphSnapshots.id })
      .from(athleteGraphSnapshots)
      .where(eq(athleteGraphSnapshots.athleteId, athleteId))
      .orderBy(desc(athleteGraphSnapshots.createdAt))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({ id: autopilotPlans.id })
      .from(autopilotPlans)
      .where(eq(autopilotPlans.athleteId, athleteId))
      .orderBy(desc(autopilotPlans.planDate))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({ id: autopilotActions.id })
      .from(autopilotActions)
      .where(eq(autopilotActions.athleteId, athleteId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select({
        id: athletePassports.id,
        status: athletePassports.status,
        readinessScore: athletePassports.readinessScore,
      })
      .from(athletePassports)
      .where(eq(athletePassports.athleteId, athleteId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    getLatestOrchestration(db, athleteId),
    getPilotProofSummary(db),
    getGtmProofSummary(db),
    sessionRow
      ? db
          .select()
          .from(demoReadinessChecks)
          .where(eq(demoReadinessChecks.sessionId, sessionRow.id))
          .orderBy(desc(demoReadinessChecks.createdAt))
      : Promise.resolve([]),
    sessionRow
      ? db
          .select()
          .from(demoWalkthroughSteps)
          .where(eq(demoWalkthroughSteps.sessionId, sessionRow.id))
          .orderBy(demoWalkthroughSteps.stepOrder)
      : Promise.resolve([]),
    sessionRow
      ? db
          .select()
          .from(demoFeedbackNotes)
          .where(eq(demoFeedbackNotes.sessionId, sessionRow.id))
          .orderBy(desc(demoFeedbackNotes.createdAt))
          .limit(20)
      : Promise.resolve([]),
  ]);

  const [proofCards, shareLinks] = passportRow
    ? await Promise.all([
        db
          .select({ id: passportProofCards.id })
          .from(passportProofCards)
          .where(eq(passportProofCards.passportId, passportRow.id)),
        db
          .select({
            shareToken: passportShareLinks.shareToken,
            status: passportShareLinks.status,
            audience: passportShareLinks.audience,
          })
          .from(passportShareLinks)
          .where(eq(passportShareLinks.passportId, passportRow.id))
          .orderBy(desc(passportShareLinks.createdAt)),
      ])
    : [[], []];

  const publishedLink = shareLinks.find(
    (l) => l.status === "active" && passportRow?.status === "published",
  );

  const missingItems: string[] = [];
  if (!athleteRow) missingItems.push("Demo athlete not found");
  if (!graphSnapshot) missingItems.push("Athlete graph snapshot missing");
  if (!planRow) missingItems.push("Autopilot plan missing");
  if (!actionRow) missingItems.push("Autopilot actions missing");
  if (!passportRow) missingItems.push("Athlete passport missing");
  if (passportRow && proofCards.length === 0) {
    missingItems.push("Passport proof cards missing");
  }
  if (!pilotSummary) missingItems.push("Pilot proof data missing — seed demo");
  if (!gtmSummary) missingItems.push("GTM proof data missing — seed demo");
  if (!sessionRow) missingItems.push("Demo session not prepared");

  const planCount = planRow ? 1 : 0;
  const actionCount = actionRow ? 1 : 0;

  const founderTalkTrack = getDemoScript(audience);

  return {
    session: sessionRow ? toSafeSession(sessionRow) : null,
    readinessScore: sessionRow?.readinessScore ?? 0,
    readinessChecks: checkRows.map(toSafeCheck),
    walkthroughSteps: stepRows.map(toSafeStep),
    routeMap: getDemoRouteMap(),
    demoAthleteSummary: athleteRow
      ? {
          athleteId: athleteRow.id,
          displayName: athleteRow.displayName,
          slug: DEMO_ATHLETE_SLUG,
          gradYear: athleteRow.gradYear,
          hasGraph: graphSnapshot !== null,
          hasPlan: planRow !== null,
          hasActions: actionRow !== null,
        }
      : null,
    autopilotState: {
      hasOrchestration: orchestration.latestRun !== null,
      hasWeeklyReview: orchestration.weeklyReview !== null,
      notificationDraftCount: orchestration.notificationDrafts.length,
      actionCount,
      planCount,
    },
    passportState: {
      exists: passportRow !== null,
      status: passportRow?.status ?? null,
      readinessScore: passportRow?.readinessScore ?? null,
      proofCardCount: proofCards.length,
      hasPublishedShareLink: publishedLink !== undefined,
      shareToken: publishedLink?.shareToken ?? null,
    },
    pilotProofState: {
      hasData: pilotSummary !== null,
      cohortName: pilotSummary?.cohortName ?? null,
      wedgeStage: pilotSummary?.wedgeStage ?? null,
    },
    gtmProofState: {
      hasData: gtmSummary !== null,
      interviewsCount: gtmSummary?.interviewsCount ?? 0,
      pipelineStage: gtmSummary?.pipelineStage ?? null,
    },
    publicShareState: {
      hasPublishedLink: publishedLink !== undefined,
      sharePath: publishedLink
        ? resolveShareRoutePath(publishedLink.shareToken)
        : null,
      isPublicSafe:
        publishedLink !== undefined &&
        ["private_share", "public_demo", "demo"].includes(
          publishedLink.audience ?? "",
        ),
    },
    feedbackNotes: feedbackRows.map(toSafeFeedback),
    missingItems,
    founderTalkTrack,
  };
}

export async function getDemoReadinessSummary(
  db: DbClient,
  sessionKey: string = DEFAULT_DEMO_SESSION_KEY,
): Promise<{ readinessScore: number; status: string } | null> {
  const [session] = await db
    .select({
      readinessScore: demoSessions.readinessScore,
      status: demoSessions.status,
    })
    .from(demoSessions)
    .where(eq(demoSessions.sessionKey, sessionKey))
    .limit(1);

  if (!session) return null;
  return {
    readinessScore: session.readinessScore,
    status: session.status,
  };
}
