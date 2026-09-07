import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { autopilotActions } from "@/db/schema";
import { autopilotPriorityRank } from "./action-priority";
import type { AutopilotActionRow } from "./create-actions-from-plan";

/**
 * Internal Autopilot action reader.
 *
 * This used to be exported from a `"use server"` module, which made it a
 * callable server action taking an athlete id with no authorization of its
 * own — any authenticated session could ask for any athlete's action rows.
 *
 * `server-only` is the fix that matches how it is actually used: the caller is
 * the shared next-step loader, invoked from Server Components that have
 * already resolved an authorized athlete id through a page guard. Nothing here
 * is reachable from a client, so there is no callable boundary left to
 * authorize.
 */

/** Bound on rows read for one athlete's queue. */
const MAX_OPEN_ACTIONS = 100;

const OPEN_STATUSES = [
  "todo",
  "in_progress",
  "submitted",
  "needs_review",
] as const;

/** Due soonest wins within a priority; undated work sorts after dated work. */
function compareActions(a: AutopilotActionRow, b: AutopilotActionRow): number {
  const byPriority =
    autopilotPriorityRank(a.priority) - autopilotPriorityRank(b.priority);
  if (byPriority !== 0) return byPriority;

  const aDue = a.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
  const bDue = b.dueDate?.getTime() ?? Number.POSITIVE_INFINITY;
  if (aDue !== bDue) return aDue - bDue;

  // Stable final key so the same queue always renders in the same order.
  return a.id.localeCompare(b.id);
}

/**
 * Recently finished work, so a completion is still visible after reload.
 *
 * The open-queue reader excludes `completed` on purpose — finished work is
 * not "do this next". The Autopilot Today list still needs a short record
 * of what just finished, or a refresh looks like the action vanished.
 */
const MAX_RECENT_COMPLETED = 8;

export async function readRecentCompletedAutopilotActions(
  athleteId: string,
): Promise<AutopilotActionRow[]> {
  return db
    .select()
    .from(autopilotActions)
    .where(
      and(
        eq(autopilotActions.athleteId, athleteId),
        eq(autopilotActions.status, "completed"),
      ),
    )
    .orderBy(desc(autopilotActions.completedAt), desc(autopilotActions.updatedAt))
    .limit(MAX_RECENT_COMPLETED);
}

export async function readOpenAutopilotActions(
  athleteId: string,
): Promise<AutopilotActionRow[]> {
  const rows = await db
    .select()
    .from(autopilotActions)
    .where(
      and(
        eq(autopilotActions.athleteId, athleteId),
        inArray(autopilotActions.status, [...OPEN_STATUSES]),
      ),
    )
    .orderBy(asc(autopilotActions.dueDate))
    .limit(MAX_OPEN_ACTIONS);

  return [...rows].sort(compareActions);
}

