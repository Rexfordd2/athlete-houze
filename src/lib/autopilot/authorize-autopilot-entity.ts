import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { agentRuns, autopilotActions, autopilotPlans } from "@/db/schema";
import { getOwnershipStore } from "@/lib/auth";
import {
  requireAthleteReadAccess,
  requireAthleteWriteAccess,
  type AthleteAccessContext,
} from "@/lib/auth/athlete-authorization";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";

/**
 * Authorization for Autopilot writes.
 *
 * Every mutation resolves the target row server-side, then requires the
 * signed-in caller to hold real access to that row's athlete. The entity id
 * arriving from the client is never trusted as proof of ownership, and no
 * demo-mutation flag is involved on these customer paths.
 */

/** Autopilot plans and actions are family/journey material. */
const AUTOPILOT_RESOURCE = "journey";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Reject malformed ids before any UUID-typed query, so a Postgres cast
 * failure cannot surface as an uncontrolled error on a private path.
 */
function requireEntityId(value: string): string {
  const trimmed = value?.trim() ?? "";
  if (!UUID_RE.test(trimmed)) throw new OwnershipAuthorizationError();
  return trimmed;
}

function requireResolvedAthleteId(athleteId: string | null | undefined): string {
  const id = athleteId?.trim() ?? "";
  if (!isOwnedAthleteUuid(id)) throw new OwnershipAuthorizationError();
  return id;
}

export async function requireAutopilotWriteAccess(
  athleteId: string,
): Promise<AthleteAccessContext> {
  return requireAthleteWriteAccess(
    getOwnershipStore(),
    requireResolvedAthleteId(athleteId),
    AUTOPILOT_RESOURCE,
  );
}

/**
 * Review authority is deliberately distinct from the athlete: an athlete
 * cannot approve or reject their own material. This does not widen any
 * relationship ceiling — it only excludes self-review.
 */
export async function requireAutopilotReviewerAccess(
  athleteId: string,
): Promise<AthleteAccessContext> {
  const access = await requireAthleteReadAccess(
    getOwnershipStore(),
    requireResolvedAthleteId(athleteId),
    AUTOPILOT_RESOURCE,
  );
  if (access.relationship.relationshipType === "athlete_self") {
    throw new OwnershipAuthorizationError();
  }
  return access;
}

type AutopilotActionRecord = typeof autopilotActions.$inferSelect;
type AutopilotPlanRecord = typeof autopilotPlans.$inferSelect;
type AgentRunRecord = typeof agentRuns.$inferSelect;

async function loadAutopilotAction(actionId: string): Promise<AutopilotActionRecord> {
  const [row] = await db
    .select()
    .from(autopilotActions)
    .where(eq(autopilotActions.id, requireEntityId(actionId)))
    .limit(1);
  // A missing row and an unauthorized row are indistinguishable to the caller.
  if (!row) throw new OwnershipAuthorizationError();
  return row;
}

export async function authorizeAutopilotActionWrite(
  actionId: string,
): Promise<{ action: AutopilotActionRecord; access: AthleteAccessContext }> {
  const action = await loadAutopilotAction(actionId);
  const access = await requireAutopilotWriteAccess(action.athleteId);
  return { action, access };
}

export async function authorizeAutopilotActionReview(
  actionId: string,
): Promise<{ action: AutopilotActionRecord; access: AthleteAccessContext }> {
  const action = await loadAutopilotAction(actionId);
  const access = await requireAutopilotReviewerAccess(action.athleteId);
  return { action, access };
}

export async function authorizeAutopilotPlanReview(
  planId: string,
): Promise<{ plan: AutopilotPlanRecord; access: AthleteAccessContext }> {
  const [plan] = await db
    .select()
    .from(autopilotPlans)
    .where(eq(autopilotPlans.id, requireEntityId(planId)))
    .limit(1);
  if (!plan) throw new OwnershipAuthorizationError();
  const access = await requireAutopilotReviewerAccess(plan.athleteId);
  return { plan, access };
}

export async function authorizeAgentRunReview(
  runId: string,
): Promise<{ run: AgentRunRecord; access: AthleteAccessContext }> {
  const [run] = await db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.id, requireEntityId(runId)))
    .limit(1);
  if (!run) throw new OwnershipAuthorizationError();
  const access = await requireAutopilotReviewerAccess(run.athleteId);
  return { run, access };
}
