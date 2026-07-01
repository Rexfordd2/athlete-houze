import { desc, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { athleteGraphSnapshots } from "@/db/schema";
import type { AutopilotPlanOutput } from "@/lib/autopilot/schemas";
import { buildAthleteContext } from "./build-athlete-context";
import { computeMomentumScores } from "./compute-momentum-scores";
import type { AthleteGraphBundle, AthleteGraphContext } from "./types";

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export interface AthleteGraphView extends AthleteGraphBundle {
  todayPlan: AutopilotPlanOutput | null;
  planHistory: Array<{
    id: string;
    planDate: Date;
    plan: AutopilotPlanOutput;
    approvalStatus: string;
    humanReviewRequired: boolean;
  }>;
}

function parsePlanJson(json: Record<string, unknown>): AutopilotPlanOutput | null {
  if (!json || typeof json !== "object") return null;
  if ("trainingMission" in json && typeof json.trainingMission === "object") {
    return json as unknown as AutopilotPlanOutput;
  }
  return null;
}

function isTodayPlan(planDate: Date) {
  return planDate.getTime() >= startOfToday().getTime();
}

export async function getAthleteGraph(
  db: DbClient,
  athleteId: string,
): Promise<AthleteGraphView> {
  const context = await buildAthleteContext(db, athleteId);
  const momentum = computeMomentumScores(context);

  const [snapshot] = await db
    .select()
    .from(athleteGraphSnapshots)
    .where(eq(athleteGraphSnapshots.athleteId, athleteId))
    .orderBy(desc(athleteGraphSnapshots.createdAt))
    .limit(1);

  const planHistory = context.plans.recentPlans
    .map((row) => {
      const plan = parsePlanJson(row.planJson);
      if (!plan) return null;
      return {
        id: row.id,
        planDate: row.planDate,
        plan,
        approvalStatus: row.approvalStatus ?? "draft",
        humanReviewRequired: row.humanReviewRequired ?? false,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p != null);

  const todayRow = planHistory.find((p) => isTodayPlan(p.planDate));
  const todayPlan = todayRow?.plan ?? null;

  return {
    context,
    momentum,
    latestSnapshotAt: snapshot?.createdAt ?? null,
    todayPlan,
    planHistory,
  };
}

/** Convenience alias for agent runners — returns context only. */
export async function getAthleteGraphContext(
  db: DbClient,
  athleteId: string,
): Promise<AthleteGraphContext> {
  return buildAthleteContext(db, athleteId);
}

export { buildAthleteContext } from "./build-athlete-context";
export { computeMomentumScores } from "./compute-momentum-scores";
export type {
  AthleteGraphContext,
  AthleteGraphBundle,
  MomentumScore,
  MomentumScores,
} from "./types";
