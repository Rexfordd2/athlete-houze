import { actionPriorities } from "@/db/schema/enums";

/**
 * Explicit urgency ranking for Autopilot actions, most urgent first.
 *
 * The `action_priority` enum is declared low → urgent, so Postgres orders it
 * that way and `ORDER BY priority ASC` returns the *least* urgent row first.
 * Anything treating the first row as the most important item was reading the
 * queue backwards, which is what the Autopilot next step did.
 *
 * Kept free of database access so the ranking can be reused by the pure
 * next-step decision and asserted directly in tests.
 */
const PRIORITY_RANK: Record<string, number> = Object.fromEntries(
  [...actionPriorities].reverse().map((name, index) => [name, index]),
);

/** Lower is more urgent. Unknown values sort last rather than first. */
export function autopilotPriorityRank(priority: string): number {
  return PRIORITY_RANK[priority] ?? actionPriorities.length;
}
