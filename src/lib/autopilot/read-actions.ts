import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { autopilotActions } from "@/db/schema";
import { actionPriorities } from "@/db/schema/enums";
import type { AutopilotActionRow } from "./create-actions-from-plan";

/**
 * Internal Autopilot action readers.
 *
 * These used to be exported from a `"use server"` module, which made them
 * callable server actions taking an athlete id and no authorization — any
 * authenticated session could ask for any athlete's action rows. Next.js also
 * requires modules marked `"use server"` to export only async functions, so
 * that file was carrying data it should not have.
 *
 * `server-only` is the fix that matches how they are actually used: both
 * callers are Server Components that have already resolved an authorized
 * athlete id through a page guard. Nothing here is reachable from a client, so
 * there is no callable boundary left to authorize.
 */

/** Bound on rows read for one athlete's queue. */
const MAX_OPEN_ACTIONS = 100;

const OPEN_STATUSES = [
  "todo",
  "in_progress",
  "submitted",
  "needs_review",
] as const;

/**
 * Highest urgency first.
 *
 * The database enum is declared low → urgent, so `ORDER BY priority ASC`
 * returns the *least* urgent row first. Anything treating the first row as
 * "most important" — which is exactly what the Autopilot next step did — was
 * therefore reading the queue backwards. Rank explicitly instead of relying on
 * the enum's declaration order.
 */
const PRIORITY_RANK: Record<string, number> = Object.fromEntries(
  [...actionPriorities].reverse().map((name, index) => [name, index]),
);

export function autopilotPriorityRank(priority: string): number {
  return PRIORITY_RANK[priority] ?? actionPriorities.length;
}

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

function startOfToday(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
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

export async function readTodaysAutopilotActions(
  athleteId: string,
  now: Date = new Date(),
): Promise<AutopilotActionRow[]> {
  const actions = await readOpenAutopilotActions(athleteId);
  const todayStart = startOfToday(now);
  return actions.filter(
    (action) =>
      !action.dueDate ||
      action.dueDate >= todayStart ||
      action.status !== "completed",
  );
}
