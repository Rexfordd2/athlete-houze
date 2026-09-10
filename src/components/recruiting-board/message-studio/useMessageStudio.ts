"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AiAssistOperation,
  AiAssistSuggestion,
  AthleteMessageContext,
  MessageOutcome,
  MessageQueueItem,
  MessageReviewChecklistState,
  MessageStatus,
  RecruitingMessageRecord,
  RecruitingMessageVersionRecord,
  TargetMessageContext,
} from "@/lib/recruiting-board/message-studio/types";
import {
  approvedFactStringsFromAthlete,
  assembleMessagePreview,
  canCopyFinalMessage,
  countWords,
  type MessageSafetyResult,
  validateMessageForCopy,
} from "@/lib/recruiting-board/message-studio/safety";
import type { ActionablePathResult } from "@/lib/recruiting-board/message-studio/actionable-path";
import type { RecruitFitBrief } from "@/lib/recruiting-board/message-studio/fit-intelligence";
import type { ClaimLedger } from "@/lib/recruiting-board/message-studio/claim-ledger";
import type {
  MessageQualityRubric,
  RecruiterQuickView,
} from "@/lib/recruiting-board/message-studio/message-quality";
import type { CampaignSnapshot } from "@/lib/recruiting-board/message-studio/campaign";
import { AI_UNAVAILABLE_PUBLIC } from "@/lib/recruiting-board/message-studio/types";
import { appendPassportShareToDraftBody } from "@/lib/recruiting-board/message-studio/passport-share-draft";

export type SaveUiState =
  | "idle"
  | "saving"
  | "saved"
  | "failed"
  | "offline"
  | "conflict";

export type StudioDraft = {
  subject: string;
  greeting: string;
  body: string;
  closing: string;
  checklist: MessageReviewChecklistState;
};

export type PendingSuggestion = {
  suggestion: AiAssistSuggestion;
  operation: AiAssistOperation;
};

const AUTOSAVE_MS = 800;
type QueueResponse = {
  sessionId: string;
  messages: RecruitingMessageRecord[];
  queue: MessageQueueItem[];
  aiAvailable: boolean;
  athleteContext: AthleteMessageContext;
};

type MessageDetailResponse = {
  message: RecruitingMessageRecord;
  versions: RecruitingMessageVersionRecord[];
  athleteContext: AthleteMessageContext;
  targetContext: TargetMessageContext | null;
  missingFacts: string[];
  actionablePath: ActionablePathResult | null;
  safety: MessageSafetyResult;
  fitBrief: RecruitFitBrief | null;
  claimLedger: ClaimLedger | null;
  qualityRubric: MessageQualityRubric | null;
  recruiterQuickView: RecruiterQuickView | null;
  campaign: CampaignSnapshot | null;
  aiAvailable: boolean;
  doNotUse: boolean;
  outreachUnlocked: boolean;
};

function draftFromMessage(message: RecruitingMessageRecord): StudioDraft {
  return {
    subject: message.subject ?? "",
    greeting: message.greeting ?? "",
    body: message.body ?? "",
    closing: message.closing ?? "",
    checklist: { ...message.checklist },
  };
}

function draftsEqual(a: StudioDraft, b: StudioDraft): boolean {
  return (
    a.subject === b.subject &&
    a.greeting === b.greeting &&
    a.body === b.body &&
    a.closing === b.closing &&
    JSON.stringify(a.checklist) === JSON.stringify(b.checklist)
  );
}

async function readJson<T>(res: Response): Promise<T & { error?: string; code?: string }> {
  return (await res.json()) as T & { error?: string; code?: string };
}

export function useMessageStudio(
  sessionId: string | null,
  options?: { initialTargetId?: string | null },
) {
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [queue, setQueue] = useState<MessageQueueItem[]>([]);
  const [messages, setMessages] = useState<RecruitingMessageRecord[]>([]);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [athleteContext, setAthleteContext] = useState<AthleteMessageContext | null>(
    null,
  );

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(
    options?.initialTargetId?.trim() || null,
  );
  const [message, setMessage] = useState<RecruitingMessageRecord | null>(null);
  const [versions, setVersions] = useState<RecruitingMessageVersionRecord[]>([]);
  const [targetContext, setTargetContext] = useState<TargetMessageContext | null>(null);
  const [missingFacts, setMissingFacts] = useState<string[]>([]);
  const [fitBrief, setFitBrief] = useState<RecruitFitBrief | null>(null);
  const [claimLedger, setClaimLedger] = useState<ClaimLedger | null>(null);
  const [qualityRubric, setQualityRubric] = useState<MessageQualityRubric | null>(null);
  const [recruiterQuickView, setRecruiterQuickView] = useState<RecruiterQuickView | null>(
    null,
  );
  const [campaign, setCampaign] = useState<CampaignSnapshot | null>(null);
  const [actionablePath, setActionablePath] = useState<ActionablePathResult | null>(
    null,
  );
  const [doNotUse, setDoNotUse] = useState(false);
  const [outreachUnlocked, setOutreachUnlocked] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [draft, setDraft] = useState<StudioDraft | null>(null);
  const [saveState, setSaveState] = useState<SaveUiState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  const [pendingSuggestion, setPendingSuggestion] = useState<PendingSuggestion | null>(
    null,
  );
  const [assistLoading, setAssistLoading] = useState(false);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [outcomeNotice, setOutcomeNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    MessageStatus | "all" | "actionable" | "needs_attention"
  >("all");

  const versionTokenRef = useRef<string | null>(null);
  const lastSavedDraftRef = useRef<StudioDraft | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipAutosaveRef = useRef(false);
  const initialTargetAppliedRef = useRef(false);
  const initialTargetId = options?.initialTargetId?.trim() || null;

  const selectedQueueItem = useMemo(
    () => queue.find((q) => q.targetId === selectedTargetId) ?? null,
    [queue, selectedTargetId],
  );

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queue.filter((item) => {
      if (q) {
        const hay =
          `${item.organizationName} ${item.level} ${item.contactReadinessLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter === "actionable") return item.actionable;
      if (statusFilter === "needs_attention") {
        return (
          item.messageStatus === "needs_athlete_review" ||
          item.messageStatus === "needs_parent_review" ||
          item.messageStatus === "writing" ||
          item.messageStatus === "follow_up_due"
        );
      }
      if (statusFilter !== "all") return item.messageStatus === statusFilter;
      return true;
    });
  }, [queue, search, statusFilter]);

  const localSafety = useMemo(() => {
    if (!draft) return null;
    return validateMessageForCopy({
      subject: draft.subject,
      greeting: draft.greeting,
      body: draft.body,
      closing: draft.closing,
      schoolName: message?.organizationName ?? selectedQueueItem?.organizationName,
      athleteName: athleteContext?.displayName,
      position: athleteContext?.position,
      graduationYear: athleteContext?.graduationYear,
      filmUrl: athleteContext?.filmUrl,
      profileUrl: athleteContext?.profileUrl,
      approvedPassportShareUrl: athleteContext?.approvedPassportShareUrl,
      approvedFactStrings: approvedFactStringsFromAthlete(athleteContext),
    });
  }, [draft, message, selectedQueueItem, athleteContext]);

  const wordCount = useMemo(() => {
    if (!draft) return 0;
    return countWords([draft.greeting, draft.body, draft.closing].filter(Boolean).join(" "));
  }, [draft]);

  const canCopy = useMemo(() => {
    if (!draft || !message || !localSafety) return false;
    return canCopyFinalMessage({
      outreachUnlocked,
      actionable: Boolean(actionablePath?.actionable && !message.isPracticeDraft),
      isPracticeDraft: message.isPracticeDraft,
      doNotUse,
      checklist: draft.checklist,
      parentReviewRequired: message.parentReviewRequired,
      parentReviewStatus: message.parentReviewStatus,
      safety: localSafety,
    });
  }, [draft, message, localSafety, outreachUnlocked, actionablePath, doNotUse]);

  const assembledPreview = useMemo(() => {
    if (!draft) return "";
    return assembleMessagePreview(draft);
  }, [draft]);

  const loadMessageDetail = useCallback(
    async (messageId: string) => {
      if (!sessionId) return;
      setDetailLoading(true);
      setDetailError(null);
      setPendingSuggestion(null);
      setAssistError(null);
      setCopyNotice(null);
      try {
        const res = await fetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}`,
          { credentials: "include" },
        );
        const data = await readJson<MessageDetailResponse>(res);
        if (!res.ok) {
          setDetailError(data.error ?? "Could not load message.");
          return;
        }
        skipAutosaveRef.current = true;
        setMessage(data.message);
        versionTokenRef.current = data.message.versionToken;
        const nextDraft = draftFromMessage(data.message);
        setDraft(nextDraft);
        lastSavedDraftRef.current = nextDraft;
        setVersions(data.versions ?? []);
        setTargetContext(data.targetContext);
        setMissingFacts(data.missingFacts ?? []);
        setFitBrief(data.fitBrief ?? null);
        setClaimLedger(data.claimLedger ?? null);
        setQualityRubric(data.qualityRubric ?? null);
        setRecruiterQuickView(data.recruiterQuickView ?? null);
        setCampaign(data.campaign ?? null);
        setActionablePath(data.actionablePath);
        setDoNotUse(Boolean(data.doNotUse));
        setOutreachUnlocked(data.outreachUnlocked !== false);
        setAiAvailable(data.aiAvailable !== false);
        if (data.athleteContext) setAthleteContext(data.athleteContext);
        setSaveState("saved");
        setSaveError(null);
        queueMicrotask(() => {
          skipAutosaveRef.current = false;
        });
      } catch {
        setDetailError("Could not load message.");
      } finally {
        setDetailLoading(false);
      }
    },
    [sessionId],
  );

  const refreshQueue = useCallback(async () => {
    if (!sessionId) return;
    setQueueLoading(true);
    setQueueError(null);
    try {
      const res = await fetch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
        { credentials: "include" },
      );
      const data = await readJson<QueueResponse>(res);
      if (!res.ok) {
        setQueueError(data.error ?? "Could not load message studio.");
        return;
      }
      const nextQueue = data.queue ?? [];
      setQueue(nextQueue);
      setMessages(data.messages ?? []);
      setAiAvailable(data.aiAvailable !== false);
      setAthleteContext(data.athleteContext ?? null);
      if (initialTargetId && !initialTargetAppliedRef.current) {
        const match = nextQueue.find((item) => item.targetId === initialTargetId);
        if (match) {
          initialTargetAppliedRef.current = true;
          if (match.messageId) {
            await loadMessageDetail(match.messageId);
          }
        }
      }
    } catch {
      setQueueError("Could not load message studio.");
    } finally {
      setQueueLoading(false);
    }
  }, [sessionId, initialTargetId, loadMessageDetail]);

  const applyMessage = useCallback((next: RecruitingMessageRecord) => {
    skipAutosaveRef.current = true;
    setMessage(next);
    versionTokenRef.current = next.versionToken;
    const nextDraft = draftFromMessage(next);
    setDraft(nextDraft);
    lastSavedDraftRef.current = nextDraft;
    setSaveState("saved");
    setSaveError(null);
    queueMicrotask(() => {
      skipAutosaveRef.current = false;
    });
  }, []);

  const ensureMessage = useCallback(
    async (targetId: string, opts?: { createFromScratch?: boolean; allowPracticeDraft?: boolean }) => {
      if (!sessionId) return null;
      setCreating(true);
      setDetailError(null);
      try {
        const res = await fetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
          {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              targetId,
              createFromScratch: opts?.createFromScratch,
              allowPracticeDraft: opts?.allowPracticeDraft,
            }),
          },
        );
        const data = await readJson<{ message: RecruitingMessageRecord }>(res);
        if (!res.ok) {
          setDetailError(data.error ?? "Could not create message.");
          return null;
        }
        await refreshQueue();
        await loadMessageDetail(data.message.id);
        return data.message;
      } catch {
        setDetailError("Could not create message.");
        return null;
      } finally {
        setCreating(false);
      }
    },
    [sessionId, refreshQueue, loadMessageDetail],
  );

  const selectSchool = useCallback(
    async (targetId: string) => {
      setSelectedTargetId(targetId);
      setCopyNotice(null);
      setOutcomeNotice(null);
      setPendingSuggestion(null);
      const existing = queue.find((q) => q.targetId === targetId);
      if (existing?.doNotUse) {
        setMessage(null);
        setDraft(null);
        setDetailError("This school is marked do not use. Choose a different school.");
        return;
      }
      if (existing?.messageId) {
        await loadMessageDetail(existing.messageId);
        return;
      }
      setMessage(null);
      setDraft(null);
      setVersions([]);
      setTargetContext(null);
      setMissingFacts([]);
      setActionablePath(null);
      setDetailError(null);
    },
    [queue, loadMessageDetail],
  );

  const createFromScratch = useCallback(async () => {
    if (!selectedTargetId) return;
    const item = queue.find((q) => q.targetId === selectedTargetId);
    await ensureMessage(selectedTargetId, {
      createFromScratch: true,
      allowPracticeDraft: item?.isPracticeOnly,
    });
  }, [selectedTargetId, queue, ensureMessage]);

  const openOrCreateMessage = useCallback(async () => {
    if (!selectedTargetId) return;
    const item = queue.find((q) => q.targetId === selectedTargetId);
    if (item?.messageId) {
      await loadMessageDetail(item.messageId);
      return;
    }
    await ensureMessage(selectedTargetId, {
      createFromScratch: !item?.hasEngineDraft && item?.actionable,
      allowPracticeDraft: item?.isPracticeOnly,
    });
  }, [selectedTargetId, queue, ensureMessage, loadMessageDetail]);

  const saveNow = useCallback(
    async (opts?: {
      status?: MessageStatus;
      explicitSave?: boolean;
      draftOverride?: StudioDraft;
    }) => {
      const payload = opts?.draftOverride ?? draft;
      if (!sessionId || !message || !payload || !versionTokenRef.current) return false;
      if (!online) {
        setSaveState("offline");
        return false;
      }
      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(message.id)}`,
          {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              versionToken: versionTokenRef.current,
              subject: payload.subject,
              body: payload.body,
              greeting: payload.greeting,
              closing: payload.closing,
              checklist: payload.checklist,
              status: opts?.status,
              explicitSave: opts?.explicitSave ?? false,
            }),
          },
        );
        const data = await readJson<{ message: RecruitingMessageRecord }>(res);
        if (res.status === 409 || data.code === "VERSION_CONFLICT") {
          setSaveState("conflict");
          setSaveError(
            data.error ??
              "This message changed elsewhere. Reload to keep the latest version.",
          );
          return false;
        }
        if (!res.ok) {
          setSaveState("failed");
          setSaveError(data.error ?? "Save failed.");
          return false;
        }
        versionTokenRef.current = data.message.versionToken;
        setMessage(data.message);
        lastSavedDraftRef.current = draftFromMessage(data.message);
        setSaveState("saved");
        void refreshQueue();
        return true;
      } catch {
        setSaveState(online ? "failed" : "offline");
        setSaveError("Save failed.");
        return false;
      }
    },
    [sessionId, message, draft, online, refreshQueue],
  );

  const updateDraft = useCallback((patch: Partial<StudioDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setCopyNotice(null);
  }, []);

  const insertApprovedPassportShare = useCallback(async () => {
    const url = athleteContext?.approvedPassportShareUrl;
    if (!url || !draft) return false;
    const nextDraft = {
      ...draft,
      body: appendPassportShareToDraftBody(draft.body, url),
    };
    skipAutosaveRef.current = true;
    setDraft(nextDraft);
    setCopyNotice(null);
    const ok = await saveNow({ explicitSave: true, draftOverride: nextDraft });
    queueMicrotask(() => {
      skipAutosaveRef.current = false;
    });
    return ok;
  }, [athleteContext?.approvedPassportShareUrl, draft, saveNow]);

  const toggleChecklist = useCallback((id: keyof MessageReviewChecklistState) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        checklist: { ...prev.checklist, [id]: !prev.checklist[id] },
      };
    });
  }, []);

  const runAssist = useCallback(
    async (operation: AiAssistOperation, customInstruction?: string) => {
      if (!sessionId || !message) return;
      if (!aiAvailable) {
        setAssistError(AI_UNAVAILABLE_PUBLIC);
        return;
      }
      setAssistLoading(true);
      setAssistError(null);
      try {
        // Flush pending edits first
        if (draft && lastSavedDraftRef.current && !draftsEqual(draft, lastSavedDraftRef.current)) {
          const ok = await saveNow({ explicitSave: true });
          if (!ok) {
            setAssistError("Save your message before asking for help.");
            return;
          }
        }
        const res = await fetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(message.id)}/assist`,
          {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              operation,
              customInstruction,
              idempotencyKey: `${message.id}-${operation}-${Date.now()}`,
            }),
          },
        );
        const data = await readJson<{
          suggestion: AiAssistSuggestion;
          aiAvailable?: boolean;
        }>(res);
        if (!res.ok) {
          if (data.aiAvailable === false || res.status === 503) {
            setAiAvailable(false);
            setAssistError(data.error ?? AI_UNAVAILABLE_PUBLIC);
          } else {
            setAssistError(data.error ?? AI_UNAVAILABLE_PUBLIC);
          }
          return;
        }
        setPendingSuggestion({ suggestion: data.suggestion, operation });
      } catch {
        setAiAvailable(false);
        setAssistError(AI_UNAVAILABLE_PUBLIC);
      } finally {
        setAssistLoading(false);
      }
    },
    [sessionId, message, aiAvailable, draft, saveNow],
  );

  const acceptSuggestion = useCallback(async () => {
    if (!sessionId || !message || !pendingSuggestion || !versionTokenRef.current) return;
    setAssistLoading(true);
    setAssistError(null);
    try {
      const s = pendingSuggestion.suggestion;
      const res = await fetch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(message.id)}/accept`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            versionToken: versionTokenRef.current,
            subject: s.revisedSubject,
            body: s.revisedBody,
            greeting: draft?.greeting,
            closing: draft?.closing,
            changeSource: "ai_rewrite",
            aiOperation: pendingSuggestion.operation,
            athleteFactIds: athleteContext?.factIds,
            targetFactIds: targetContext?.factIds,
          }),
        },
      );
      const data = await readJson<{ message: RecruitingMessageRecord }>(res);
      if (res.status === 409) {
        setSaveState("conflict");
        setAssistError(data.error ?? "Version conflict. Reload and try again.");
        return;
      }
      if (!res.ok) {
        setAssistError(data.error ?? "Could not accept suggestion.");
        return;
      }
      applyMessage(data.message);
      setPendingSuggestion(null);
      await loadMessageDetail(data.message.id);
    } catch {
      setAssistError("Could not accept suggestion.");
    } finally {
      setAssistLoading(false);
    }
  }, [
    sessionId,
    message,
    pendingSuggestion,
    draft,
    athleteContext,
    targetContext,
    applyMessage,
    loadMessageDetail,
  ]);

  const keepCurrent = useCallback(() => {
    setPendingSuggestion(null);
    setAssistError(null);
  }, []);

  const tryAgainAssist = useCallback(async () => {
    if (!pendingSuggestion) return;
    const op = pendingSuggestion.operation;
    setPendingSuggestion(null);
    await runAssist(op);
  }, [pendingSuggestion, runAssist]);

  const copyMessage = useCallback(async () => {
    if (!canCopy || !draft || !message || !sessionId) return;
    const text = assembleMessagePreview(draft);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setCopyNotice("Could not copy. Select the text and copy it yourself.");
      return;
    }
    const saved = await saveNow({ status: "ready_to_copy", explicitSave: true });
    if (!saved && saveState === "conflict") return;

    try {
      const res = await fetch(
        `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(message.id)}/outcome`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            versionToken: versionTokenRef.current,
            outcome: "copied" satisfies MessageOutcome,
          }),
        },
      );
      const data = await readJson<{
        message: RecruitingMessageRecord;
        copyOnlyReminder: string | null;
      }>(res);
      if (res.ok && data.message) {
        applyMessage(data.message);
        setCopyNotice(
          data.copyOnlyReminder ??
            "Copied. Send it yourself through the official path you verified.",
        );
        void refreshQueue();
      } else {
        setCopyNotice(
          "Copied. Send it yourself through the official path you verified.",
        );
      }
    } catch {
      setCopyNotice(
        "Copied. Send it yourself through the official path you verified.",
      );
    }
  }, [
    canCopy,
    draft,
    message,
    sessionId,
    saveNow,
    saveState,
    applyMessage,
    refreshQueue,
  ]);

  const logOutcome = useCallback(
    async (outcome: MessageOutcome, notes?: string) => {
      if (!sessionId || !message || !versionTokenRef.current) return;
      try {
        const res = await fetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(message.id)}/outcome`,
          {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              versionToken: versionTokenRef.current,
              outcome,
              notes,
            }),
          },
        );
        const data = await readJson<{ message: RecruitingMessageRecord }>(res);
        if (!res.ok) {
          setOutcomeNotice(data.error ?? "Could not log outcome.");
          return;
        }
        applyMessage(data.message);
        setOutcomeNotice("Outcome saved.");
        void refreshQueue();
      } catch {
        setOutcomeNotice("Could not log outcome.");
      }
    },
    [sessionId, message, applyMessage, refreshQueue],
  );

  const restoreVersion = useCallback(
    async (versionNumber: number) => {
      if (!sessionId || !message || !versionTokenRef.current) return;
      try {
        const res = await fetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(message.id)}/versions`,
          {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              versionToken: versionTokenRef.current,
              versionNumber,
            }),
          },
        );
        const data = await readJson<{ message: RecruitingMessageRecord }>(res);
        if (!res.ok) {
          setDetailError(data.error ?? "Could not restore version.");
          return;
        }
        await loadMessageDetail(data.message.id);
      } catch {
        setDetailError("Could not restore version.");
      }
    },
    [sessionId, message, loadMessageDetail],
  );

  const reloadAfterConflict = useCallback(async () => {
    if (!message) return;
    await loadMessageDetail(message.id);
  }, [message, loadMessageDetail]);

  // Online / offline
  useEffect(() => {
    function onOnline() {
      setOnline(true);
    }
    function onOffline() {
      setOnline(false);
      setSaveState("offline");
    }
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Initial queue load (defer to avoid synchronous setState-in-effect lint)
  useEffect(() => {
    const handle = window.setTimeout(() => {
      void refreshQueue();
    }, 0);
    return () => window.clearTimeout(handle);
  }, [refreshQueue]);

  // Autosave debounce
  useEffect(() => {
    if (!draft || !message || skipAutosaveRef.current) return;
    if (lastSavedDraftRef.current && draftsEqual(draft, lastSavedDraftRef.current)) {
      return;
    }
    if (!online) {
      return;
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void saveNow();
    }, AUTOSAVE_MS);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [draft, message, online, saveNow]);

  const hasActionableTargets = useMemo(
    () => queue.some((q) => q.actionable && !q.doNotUse),
    [queue],
  );

  const hasAnyMessages = messages.length > 0 || queue.some((q) => q.messageId);
  const hasEngineDrafts = queue.some((q) => q.hasEngineDraft);

  return {
    queueLoading,
    queueError,
    queue: filteredQueue,
    rawQueue: queue,
    messages,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    selectedTargetId,
    selectedQueueItem,
    selectSchool,
    message,
    draft,
    updateDraft,
    insertApprovedPassportShare,
    toggleChecklist,
    versions,
    athleteContext,
    targetContext,
    missingFacts,
    actionablePath,
    doNotUse,
    outreachUnlocked,
    detailLoading,
    detailError,
    creating,
    createFromScratch,
    openOrCreateMessage,
    saveState: !online ? ("offline" as const) : saveState,
    saveError,
    saveNow,
    localSafety,
    wordCount,
    canCopy,
    assembledPreview,
    copyMessage,
    copyNotice,
    logOutcome,
    outcomeNotice,
    aiAvailable,
    assistLoading,
    assistError,
    pendingSuggestion,
    runAssist,
    acceptSuggestion,
    keepCurrent,
    tryAgainAssist,
    restoreVersion,
    reloadAfterConflict,
    refreshQueue,
    hasActionableTargets,
    hasAnyMessages,
    hasEngineDrafts,
    fitBrief,
    claimLedger,
    qualityRubric,
    recruiterQuickView,
    campaign,
    aiUnavailableMessage: AI_UNAVAILABLE_PUBLIC,
  };
}

export type MessageStudioController = ReturnType<typeof useMessageStudio>;
