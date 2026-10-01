import { isDoNotUseTarget } from "./target-board";
import type { RecruitingTarget, TargetStatusMap, TargetWorkflowStatus, UrlVerification } from "./types";

export const TARGET_STATUS_LABELS: Record<TargetWorkflowStatus, string> = {
  new: "New",
  needs_review: "Needs review",
  source_verified: "Source verified",
  draft_ready: "Draft ready",
  contacted_manually: "Contacted manually",
  follow_up_needed: "Follow-up needed",
  replied: "Replied",
  not_a_fit: "Not a fit",
  do_not_use: "Do not use",
};

export const TARGET_STATUS_SELECT_ORDER: TargetWorkflowStatus[] = [
  "new",
  "needs_review",
  "source_verified",
  "draft_ready",
  "contacted_manually",
  "follow_up_needed",
  "replied",
  "not_a_fit",
  "do_not_use",
];

export interface TargetStatusProgress {
  total: number;
  verified: number;
  draftReady: number;
  contactedManually: number;
  followUpNeeded: number;
  needsReview: number;
}

export function isTargetWorkflowStatus(value: string): value is TargetWorkflowStatus {
  return value in TARGET_STATUS_LABELS;
}

export function getDefaultTargetStatus(target: RecruitingTarget): TargetWorkflowStatus {
  if (isDoNotUseTarget(target) || target.reviewFlags.includes("needs_manual_review")) {
    return "do_not_use";
  }
  if (target.reviewFlags.includes("stale")) {
    return "needs_review";
  }
  if (target.reviewFlags.includes("fallback_only")) {
    return "needs_review";
  }
  return "new";
}

export function isSourceVerifiedForTarget(
  targetId: string,
  verifications: UrlVerification[],
): boolean {
  return verifications.some((verification) => verification.targetId === targetId);
}

export function validateTargetStatusChange(
  nextStatus: TargetWorkflowStatus,
  sourceVerified: boolean,
): { ok: boolean; reason?: string } {
  if (nextStatus === "draft_ready" && !sourceVerified) {
    return {
      ok: false,
      reason: "Verify the source URL on the board before marking this target draft ready.",
    };
  }
  return { ok: true };
}

export function isDraftCopyHiddenForTarget(
  target: RecruitingTarget,
  workflowStatus: TargetWorkflowStatus,
): boolean {
  return workflowStatus === "do_not_use" || isDoNotUseTarget(target);
}

export function findTargetByOrganizationName(
  targets: RecruitingTarget[],
  organizationName: string,
): RecruitingTarget | undefined {
  return targets.find((target) => target.organizationName === organizationName);
}

export function normalizeTargetStatuses(
  targets: RecruitingTarget[],
  stored: TargetStatusMap | null | undefined,
  verifications: UrlVerification[],
  now = new Date(),
): TargetStatusMap {
  const map: TargetStatusMap = { ...(stored ?? {}) };

  for (const target of targets) {
    const existing = map[target.id];
    const status = existing?.status && isTargetWorkflowStatus(existing.status)
      ? existing.status
      : getDefaultTargetStatus(target);

    map[target.id] = {
      targetId: target.id,
      status,
      updatedAt: existing?.updatedAt ?? now.toISOString(),
    };
  }

  return map;
}

export function computeTargetStatusProgress(
  targets: RecruitingTarget[],
  statuses: TargetStatusMap,
): TargetStatusProgress {
  const progress: TargetStatusProgress = {
    total: targets.length,
    verified: 0,
    draftReady: 0,
    contactedManually: 0,
    followUpNeeded: 0,
    needsReview: 0,
  };

  for (const target of targets) {
    const status = statuses[target.id]?.status ?? getDefaultTargetStatus(target);
    if (status === "source_verified") progress.verified += 1;
    if (status === "draft_ready") progress.draftReady += 1;
    if (status === "contacted_manually") progress.contactedManually += 1;
    if (status === "follow_up_needed") progress.followUpNeeded += 1;
    if (status === "needs_review") progress.needsReview += 1;
  }

  return progress;
}

export function buildInitialTargetStatuses(
  targets: RecruitingTarget[],
  now = new Date(),
): TargetStatusMap {
  const map: TargetStatusMap = {};
  for (const target of targets) {
    map[target.id] = {
      targetId: target.id,
      status: getDefaultTargetStatus(target),
      updatedAt: now.toISOString(),
    };
  }
  return map;
}

export function patchTargetStatus(
  statuses: TargetStatusMap,
  targetId: string,
  status: TargetWorkflowStatus,
  now = new Date(),
): TargetStatusMap {
  return {
    ...statuses,
    [targetId]: {
      targetId,
      status,
      updatedAt: now.toISOString(),
    },
  };
}

export function autoAdvanceStatusAfterSourceVerification(
  currentStatus: TargetWorkflowStatus,
): TargetWorkflowStatus {
  if (currentStatus === "new" || currentStatus === "needs_review") {
    return "source_verified";
  }
  return currentStatus;
}

export function getSelectableTargetStatuses(
  sourceVerified: boolean,
): { value: TargetWorkflowStatus; label: string; disabled: boolean }[] {
  return TARGET_STATUS_SELECT_ORDER.map((value) => ({
    value,
    label: TARGET_STATUS_LABELS[value],
    disabled: value === "draft_ready" && !sourceVerified,
  }));
}
