import { and, eq } from "drizzle-orm";
import type { DbClient, DbExecutor } from "@/db/client";
import { autopilotActions, autopilotPlans } from "@/db/schema";
import { generateAutopilotPlan } from "@/lib/autopilot/generate-plan";
import type { HouzeGmOutput, RecommendedAction } from "./types";

export async function ensureOrchestrationPlan(
  db: DbClient,
  athleteId: string,
): Promise<void> {
  await generateAutopilotPlan(db, athleteId);
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function resolvePlanId(db: DbExecutor, athleteId: string): Promise<string> {
  const [planRow] = await db
    .select({ id: autopilotPlans.id })
    .from(autopilotPlans)
    .where(
      and(
        eq(autopilotPlans.athleteId, athleteId),
        eq(autopilotPlans.planDate, startOfToday()),
      ),
    )
    .limit(1);

  if (!planRow) {
    throw new Error("Failed to resolve autopilot plan for orchestrated actions");
  }

  return planRow.id;
}

function endOfToday(): Date {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

function categoryInstructions(category: RecommendedAction["category"], action: RecommendedAction): string {
  switch (category) {
    case "training":
      return `Complete GM-prescribed training focus: ${action.description}`;
    case "content":
      return `Capture and log content proof: ${action.description}`;
    case "recruiting":
      return `Execute recruiting touchpoint: ${action.description}`;
    case "opportunity":
      return `Advance opportunity unlock: ${action.description}`;
    case "recovery":
      return `Log recovery session: ${action.description}`;
    case "parent":
      return `Review parent-facing summary: ${action.description}`;
    default:
      return action.description;
  }
}

export interface CreateOrchestratedActionsResult {
  createdActionIds: string[];
  existingActionIds: string[];
}

export async function createOrchestratedActions(
  db: DbExecutor,
  athleteId: string,
  orchestrationRunId: string,
  recommendedActions: HouzeGmOutput["recommendedActions"],
): Promise<CreateOrchestratedActionsResult> {
  const planId = await resolvePlanId(db, athleteId);

  const existingBefore = await db
    .select({ id: autopilotActions.id, actionKey: autopilotActions.actionKey })
    .from(autopilotActions)
    .where(eq(autopilotActions.planId, planId));
  const existingKeys = new Set(existingBefore.map((row) => row.actionKey));

  if (recommendedActions.length > 0) {
    await db
      .insert(autopilotActions)
      .values(
        recommendedActions.map((action) => ({
          athleteId,
          planId,
          actionKey: action.actionKey,
          category: action.category,
          title: action.title,
          description: action.description,
          whyItMatters: action.reason,
          instructions: categoryInstructions(action.category, action),
          expectedOutcome: `GM orchestration — ${action.sourceAgentId}`,
          dueDate: endOfToday(),
          status: "todo" as const,
          priority: action.priority,
          humanReviewRequired: action.humanReviewRequired,
          approvalStatus: action.approvalStatus,
          metadata: {
            source: "houze_gm_orchestration",
            orchestrationRunId,
            sourceAgentId: action.sourceAgentId,
            reason: action.reason,
            ...(action.metadata ?? {}),
          },
        })),
      )
      .onConflictDoNothing({
        target: [autopilotActions.planId, autopilotActions.actionKey],
      });
  }

  const allForPlan = await db
    .select({ id: autopilotActions.id, actionKey: autopilotActions.actionKey })
    .from(autopilotActions)
    .where(eq(autopilotActions.planId, planId));

  const recommendedKeys = new Set(recommendedActions.map((a) => a.actionKey));
  const matching = allForPlan.filter((row) => recommendedKeys.has(row.actionKey));

  const createdActionIds = matching
    .filter((row) => !existingKeys.has(row.actionKey))
    .map((row) => row.id);
  const existingActionIds = matching
    .filter((row) => existingKeys.has(row.actionKey))
    .map((row) => row.id);

  return { createdActionIds, existingActionIds };
}
