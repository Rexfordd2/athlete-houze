import {
  decideRecruitingNextAction,
  type DecideRecruitingNextActionInput,
  type RecruitingPrimaryAction,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import type { RecruitingJobStatus } from "@/lib/recruiting-board/types";
import { FITMAP_SHORTLIST_PATH, withFitMapSession } from "./paths";

function reviewTopProgramsAction(sessionId: string, targetCount: number): RecruitingPrimaryAction {
  return {
    actionKey: "review_top_programs",
    title: "Review your top programs",
    whyItMatters: `Your board already has ${targetCount} stored program${targetCount === 1 ? "" : "s"}. Open the shortlist to inspect them. Passport and athlete-owned Autopilot stay locked until legal setup and athlete ownership are complete.`,
    estimatedEffort: "5 minutes",
    destinationRoute: withFitMapSession(FITMAP_SHORTLIST_PATH, sessionId),
    ctaLabel: "Review your top programs",
    blocking: false,
  };
}

export function decideFitMapHomeAction(input: {
  sessionId: string | null;
  status?: RecruitingJobStatus | string | null;
  targetCount: number;
  nextActionInput?: DecideRecruitingNextActionInput;
}): RecruitingPrimaryAction {
  const sessionId = input.sessionId;
  const status = input.status ?? input.nextActionInput?.status ?? null;
  const targetCount = input.targetCount;

  if (!sessionId) {
    return decideRecruitingNextAction(input.nextActionInput ?? { sessionId });
  }

  if (status === "failed" || status === "pending" || status === "running") {
    return decideRecruitingNextAction({
      ...(input.nextActionInput ?? { sessionId }),
      sessionId,
      status,
    });
  }

  if (status === "completed_empty" || (status === "completed" && targetCount === 0)) {
    return decideRecruitingNextAction({
      ...(input.nextActionInput ?? { sessionId }),
      sessionId,
      status: "completed_empty",
    });
  }

  if (targetCount > 0) {
    const next = decideRecruitingNextAction({
      ...(input.nextActionInput ?? { sessionId }),
      sessionId,
      status: "completed",
      package: input.nextActionInput?.package,
    });
    if (next.actionKey === "board_not_built" || next.actionKey === "incomplete_profile") {
      return reviewTopProgramsAction(sessionId, targetCount);
    }
    return next;
  }

  return decideRecruitingNextAction(input.nextActionInput ?? { sessionId });
}
