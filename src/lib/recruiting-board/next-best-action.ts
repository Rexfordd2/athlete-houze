import {
  getTargetVerificationBadge,
  selectTop5ToVerify,
  type BoardTargetViewContext,
} from "./target-board";
import {
  findTargetByOrganizationName,
  isDraftCopyHiddenForTarget,
} from "./target-status";
import { WEEKLY_TRACKER_PLAN } from "./weekly-tracker";
import type {
  OutreachDraft,
  RecruitingTarget,
  TargetWorkflowStatus,
  WeeklyRecruitingTracker,
} from "./types";

export function findNextUnverifiedBoardItem(
  items: BoardTargetViewContext[],
): BoardTargetViewContext | null {
  if (items.length === 0) return null;

  const itemById = new Map(items.map((item) => [item.target.id, item]));
  const topTargets = selectTop5ToVerify(items.map((item) => item.target));

  for (const target of topTargets) {
    const item = itemById.get(target.id);
    if (item && isUnverifiedBoardItem(item)) {
      return item;
    }
  }

  const ranked = [...items].sort((a, b) => a.target.targetRank - b.target.targetRank);
  return ranked.find(isUnverifiedBoardItem) ?? null;
}

function isUnverifiedBoardItem(item: BoardTargetViewContext): boolean {
  if (item.verified) return false;
  const badge = getTargetVerificationBadge(item.target, item.verified, item.sourceOpened);
  return badge !== "do_not_use" && badge !== "verified";
}

export function findNextDraftToPersonalize(input: {
  drafts: OutreachDraft[];
  targets: RecruitingTarget[];
  targetStatuses: Record<string, { status: TargetWorkflowStatus } | undefined>;
  outreachUnlocked: boolean;
}): OutreachDraft | null {
  if (!input.outreachUnlocked) return null;

  for (const draft of input.drafts) {
    const target = findTargetByOrganizationName(input.targets, draft.organizationName);
    const workflowStatus = target ? input.targetStatuses[target.id]?.status : undefined;
    const draftHidden =
      target && workflowStatus
        ? isDraftCopyHiddenForTarget(target, workflowStatus)
        : false;

    if (!draftHidden) {
      return draft;
    }
  }

  return null;
}

export function findNextTrackerDay(
  tracker: WeeklyRecruitingTracker,
): (typeof WEEKLY_TRACKER_PLAN)[number] | null {
  for (const day of WEEKLY_TRACKER_PLAN) {
    const status = tracker.days[day.id]?.status ?? "not_started";
    if (status === "not_started" || status === "in_progress") {
      return day;
    }
  }
  return null;
}

export function scrollToRecruitingElement(elementId: string) {
  const element = document.getElementById(elementId);
  if (!element) return;
  element.scrollIntoView({ behavior: "smooth", block: "center" });
}

export function recruitingBoardTargetElementId(targetId: string) {
  return `recruiting-target-${targetId}`;
}

export function recruitingDraftElementId(draftId: string) {
  return `recruiting-draft-${draftId}`;
}

export function recruitingTrackerDayElementId(dayId: string) {
  return `recruiting-tracker-${dayId}`;
}

export function formatNextVerifyLabel(target: RecruitingTarget): string {
  const name = target.organizationName.trim();
  if (name.length <= 28) return name;
  return `${name.slice(0, 25)}…`;
}
