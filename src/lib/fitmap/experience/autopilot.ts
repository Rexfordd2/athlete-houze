import {
  decideRecruitingNextAction,
  type RecruitingPrimaryAction,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import type { AutopilotPlanOutput } from "@/lib/autopilot/schemas";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";

export const FITMAP_AUTOPILOT_ACTION_KEY = "recruiting-fitmap-review";

export interface FitMapAutopilotAction {
  title: string;
  whyItMatters: string;
  destinationRoute: string;
  ctaLabel: string;
  actionKey: typeof FITMAP_AUTOPILOT_ACTION_KEY;
  draftOnly: true;
  autoContact: false;
}

const DEFAULT_FITMAP_ACTION: RecruitingPrimaryAction = {
  actionKey: "shortlist_missing",
  title: "Open Recruiting FitMap",
  whyItMatters:
    "Review school-fit labels on your current Recruiting Board. This is a planning step, not outreach.",
  estimatedEffort: "5 minutes",
  destinationRoute: RECRUITING_FITMAP_PATH,
  ctaLabel: "Open Recruiting FitMap",
  blocking: false,
};

export function defaultFitMapPlanningAction(): RecruitingPrimaryAction {
  return { ...DEFAULT_FITMAP_ACTION };
}

export function fitMapActionForAutopilot(
  nextAction?: RecruitingPrimaryAction | null,
): FitMapAutopilotAction {
  const action = nextAction ?? decideRecruitingNextAction({ sessionId: null });
  const destination = action.destinationRoute.includes("recruiting-fitmap")
    ? action.destinationRoute
    : action.destinationRoute.includes("recruiting-board")
      ? action.destinationRoute
      : RECRUITING_FITMAP_PATH;
  return {
    title: action.title,
    whyItMatters: `${action.whyItMatters} Draft-only — Autopilot does not email or text coaches.`,
    destinationRoute: destination,
    ctaLabel: action.ctaLabel,
    actionKey: FITMAP_AUTOPILOT_ACTION_KEY,
    draftOnly: true,
    autoContact: false,
  };
}

export function applyFitMapAutopilotOverlay(
  plan: AutopilotPlanOutput,
  nextAction?: RecruitingPrimaryAction | null,
): AutopilotPlanOutput {
  const fitMapAction = fitMapActionForAutopilot(nextAction ?? defaultFitMapPlanningAction());
  return {
    ...plan,
    recruitingMission: {
      ...plan.recruitingMission,
      schoolFitReason: `${fitMapAction.title}. ${fitMapAction.whyItMatters} ${plan.recruitingMission.schoolFitReason}`.trim(),
    },
    fitMapAction,
  };
}
