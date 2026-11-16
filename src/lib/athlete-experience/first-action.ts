import type { RecruitingPrimaryActionKey } from "@/lib/recruiting-board/decide-recruiting-next-action";

/**
 * Home may collapse to one action only before any recruiting work is saved.
 *
 * A reload failure, a saved Autopilot action, a Proof Sprint case, or work
 * waiting on a reviewer is a return visit. Those states keep the queue so a
 * load problem is never presented as "start over."
 */
const FIRST_ACTION_KEYS = new Set<RecruitingPrimaryActionKey>([
  "incomplete_profile",
  "board_not_built",
]);

export function homeShowsSingleFirstAction(input: {
  recruitingActionKey: RecruitingPrimaryActionKey;
  loadError: string | null;
  awaitingCount: number;
  hasSavedAutopilotAction: boolean;
  hasServiceCase: boolean;
  emphasizedStepId: string | null;
}): boolean {
  if (input.loadError) return false;
  if (!FIRST_ACTION_KEYS.has(input.recruitingActionKey)) return false;
  if (input.awaitingCount > 0) return false;
  if (input.hasSavedAutopilotAction) return false;
  if (input.hasServiceCase) return false;
  return input.emphasizedStepId?.startsWith("recruiting:") === true;
}
