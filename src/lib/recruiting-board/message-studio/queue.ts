import type { OutreachDraft, RecruitingTarget, TargetStatusMap, TargetWorkflowStatus } from "../types";
import { resolveActionablePath } from "./actionable-path";
import {
  MESSAGE_STATUS_LABELS,
  type MessageQueueItem,
  type MessageStatus,
  type RecruitingMessageRecord,
} from "./types";

function workflowStatusFromMap(
  targetStatuses: TargetStatusMap | Record<string, TargetWorkflowStatus | string> | null | undefined,
  targetId: string,
): TargetWorkflowStatus | string {
  const raw = targetStatuses?.[targetId];
  if (!raw) return "new";
  if (typeof raw === "string") return raw;
  if (typeof raw === "object" && "status" in raw && typeof raw.status === "string") {
    return raw.status;
  }
  return "new";
}

export function findEngineDraftForTarget(
  drafts: OutreachDraft[],
  target: RecruitingTarget,
): OutreachDraft | null {
  const byOrg = drafts.find(
    (d) =>
      d.organizationName.trim().toLowerCase() ===
      target.organizationName.trim().toLowerCase(),
  );
  return byOrg ?? null;
}

export function buildMessageQueue(input: {
  bestTargets: RecruitingTarget[];
  messages: RecruitingMessageRecord[];
  engineDrafts: OutreachDraft[];
  targetStatuses: TargetStatusMap | Record<string, TargetWorkflowStatus | string> | null;
  search?: string;
  statusFilter?: MessageStatus | "all" | "actionable" | "needs_attention";
}): MessageQueueItem[] {
  const messagesByTarget = new Map(
    input.messages.map((m) => [m.targetId, m] as const),
  );
  const search = (input.search ?? "").trim().toLowerCase();
  const filter = input.statusFilter ?? "all";

  const items: MessageQueueItem[] = input.bestTargets.map((target) => {
    const path = resolveActionablePath(target);
    const message = messagesByTarget.get(target.id) ?? null;
    const workflow = workflowStatusFromMap(input.targetStatuses, target.id);
    const doNotUse = workflow === "do_not_use";
    const hasEngineDraft = Boolean(findEngineDraftForTarget(input.engineDrafts, target));
    const messageStatus: MessageStatus = doNotUse
      ? "do_not_use"
      : (message?.status ?? "not_started");

    return {
      targetId: target.id,
      organizationName: target.organizationName,
      level: target.opportunityLevel || target.targetTier || "",
      state: null,
      contactReadinessLabel: doNotUse
        ? "Do not use"
        : path.contactReadinessLabel,
      messageStatus,
      messageStatusLabel: MESSAGE_STATUS_LABELS[messageStatus],
      lastSavedAt: message?.updatedAt ?? null,
      messageId: message?.id ?? null,
      actionable: path.actionable && !doNotUse,
      destinationType: path.destinationType,
      destinationUrl: path.destinationUrl,
      isPracticeOnly: path.practiceOnly || !path.actionable,
      doNotUse,
      hasEngineDraft,
    };
  });

  return items.filter((item) => {
    if (search) {
      const hay = `${item.organizationName} ${item.level} ${item.contactReadinessLabel}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (filter === "actionable") return item.actionable;
    if (filter === "needs_attention") {
      return (
        item.messageStatus === "needs_athlete_review" ||
        item.messageStatus === "needs_parent_review" ||
        item.messageStatus === "writing" ||
        item.messageStatus === "follow_up_due"
      );
    }
    if (filter !== "all") return item.messageStatus === filter;
    return true;
  });
}
