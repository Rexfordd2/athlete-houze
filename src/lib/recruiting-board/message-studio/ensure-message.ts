import type { OutreachDraft, RecruitingIntakeInput, RecruitingTarget } from "../types";
import { resolveActionablePath, canCreateMessageWorkspace } from "./actionable-path";
import type { RecruitingMessageStore } from "./store.types";
import type {
  MessageDestinationType,
  ParentReviewStatus,
  RecruitingMessageRecord,
} from "./types";

export type EnsureMessageInput = {
  store: RecruitingMessageStore;
  sessionId: string;
  athleteId: string;
  target: RecruitingTarget;
  engineDraft?: OutreachDraft | null;
  intake?: Partial<RecruitingIntakeInput> | null;
  youthPath?: boolean;
  userId?: string | null;
  /** Explicit create-from-scratch (zero engine draft) */
  createFromScratch?: boolean;
  allowPracticeDraft?: boolean;
};

function splitEngineDraft(draft: OutreachDraft): {
  subject: string;
  body: string;
  greeting: string;
  closing: string;
} {
  const subject = (draft.draftSubject || "").trim();
  const body = (draft.draftBody || "").trim();
  const lines = body.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  let greeting = "";
  let closing = "";
  let middle = body;
  if (lines.length >= 2) {
    const first = lines[0] ?? "";
    if (/^(hi|hello|dear|good\s)/i.test(first)) {
      greeting = first;
      middle = lines.slice(1).join("\n\n");
    }
    const last = lines[lines.length - 1] ?? "";
    if (/^(thank|sincerely|respectfully|best|regards)/i.test(last)) {
      closing = last;
      middle = lines.slice(greeting ? 1 : 0, -1).join("\n\n");
    }
  }
  return { subject, body: middle || body, greeting, closing };
}

function parentReviewForYouth(youthPath: boolean): {
  parentReviewRequired: boolean;
  parentReviewStatus: ParentReviewStatus;
} {
  if (youthPath) {
    return {
      parentReviewRequired: true,
      parentReviewStatus: "pending",
    };
  }
  return {
    parentReviewRequired: false,
    parentReviewStatus: "not_required",
  };
}

/**
 * Idempotently ensure a persistent message workspace for a target.
 * Engine drafts become immutable starters (engine_starter version) without mutating packages.
 */
export async function ensureMessageWorkspace(
  input: EnsureMessageInput,
): Promise<{
  message: RecruitingMessageRecord | null;
  created: boolean;
  blockedReason: string | null;
}> {
  const { store, sessionId, athleteId, target } = input;
  const path = resolveActionablePath(target);
  const hasEngineDraft = Boolean(input.engineDraft);
  const doNotUse = false; // caller should filter; still gate create

  const eligibility = canCreateMessageWorkspace({
    actionable: path.actionable,
    hasEngineDraft,
    doNotUse,
  });

  if (!eligibility.allowed) {
    if (input.allowPracticeDraft && path.destinationUrl) {
      // practice path continues below
    } else {
      return {
        message: null,
        created: false,
        blockedReason: eligibility.reason,
      };
    }
  }

  const existingByTarget = await store.findByTarget(sessionId, target.id);
  if (existingByTarget) {
    return { message: existingByTarget, created: false, blockedReason: null };
  }

  if (input.engineDraft) {
    const existingByDraft = await store.findBySourceDraft(
      sessionId,
      input.engineDraft.id,
    );
    if (existingByDraft) {
      return { message: existingByDraft, created: false, blockedReason: null };
    }
  }

  if (
    !hasEngineDraft &&
    !input.createFromScratch &&
    !path.actionable &&
    !input.allowPracticeDraft
  ) {
    return {
      message: null,
      created: false,
      blockedReason: "Select a verified destination before creating a message.",
    };
  }

  if (!hasEngineDraft && input.createFromScratch && !path.actionable) {
    // Practice workspaces may still open when the athlete explicitly allows
    // practice drafts and a destination URL exists for the school.
    if (!(input.allowPracticeDraft && path.destinationUrl)) {
      return {
        message: null,
        created: false,
        blockedReason:
          "Create from scratch requires a verified actionable destination.",
      };
    }
  }

  const parent = parentReviewForYouth(Boolean(input.youthPath));
  const starter = input.engineDraft
    ? splitEngineDraft(input.engineDraft)
    : {
        subject: "",
        body: "",
        greeting: "",
        closing: "",
      };

  const isPractice =
    !path.actionable || path.practiceOnly || eligibility.mode === "practice";

  const destinationType: MessageDestinationType = isPractice
    ? path.destinationType === "none"
      ? "practice_only"
      : path.destinationType
    : path.destinationType;

  const message = await store.create({
    athleteId,
    recruitingSessionId: sessionId,
    targetId: target.id,
    sourceOutreachDraftId: input.engineDraft?.id ?? null,
    organizationId: target.organizationId || null,
    organizationName: target.organizationName,
    subject: starter.subject,
    body: starter.body,
    greeting: starter.greeting,
    closing: starter.closing,
    destinationType,
    destinationReference: path.destinationUrl,
    parentReviewRequired: parent.parentReviewRequired,
    parentReviewStatus: parent.parentReviewStatus,
    isPracticeDraft: isPractice,
    changeSource: input.engineDraft ? "engine_starter" : "athlete_edit",
    createdByUserId: input.userId ?? null,
    status: starter.subject || starter.body ? "writing" : "not_started",
  });

  return { message, created: true, blockedReason: null };
}
