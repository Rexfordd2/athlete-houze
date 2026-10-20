import { and, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { autopilotActions } from "@/db/schema";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import type { ActionStatus } from "./action-schemas";
import { actorStillAuthorized, type AutopilotActor } from "./autopilot-actor";

/**
 * Statuses a writer may set directly. Completion and the review states only
 * move through `completeAutopilotAction` and the review flow, so a status write
 * can never place an action in a reviewer's queue or mark it done.
 */
export const DIRECTLY_SETTABLE_ACTION_STATUSES = ["todo", "in_progress", "skipped"] as const;

export function isDirectlySettableActionStatus(status: ActionStatus): boolean {
  return (DIRECTLY_SETTABLE_ACTION_STATUSES as readonly string[]).includes(status);
}

/**
 * Set an action's workflow status for an already-authorized actor. The write
 * only lands on the actor's athlete while their relationship is still active.
 */
export async function updateAutopilotActionStatus(
  db: DbClient,
  actor: AutopilotActor,
  actionId: string,
  status: ActionStatus,
): Promise<void> {
  if (status === "completed") {
    throw new Error(
      "Invalid status: completion must go through completeAutopilotAction",
    );
  }
  if (!isDirectlySettableActionStatus(status)) {
    throw new Error("Invalid status: review states are set by the review flow");
  }

  const updated = await db
    .update(autopilotActions)
    .set({ status, updatedAt: new Date() })
    .where(
      and(
        eq(autopilotActions.id, actionId),
        eq(autopilotActions.athleteId, actor.athleteId),
        actorStillAuthorized(actor),
      ),
    )
    .returning({ id: autopilotActions.id });

  if (updated.length === 0) throw new OwnershipAuthorizationError();
}
