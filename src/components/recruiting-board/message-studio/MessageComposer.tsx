"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { HydrationSafeInput, HydrationSafeTextarea } from "@/components/ui/HydrationSafeField";
import { cn } from "@/lib/cn";
import {
  MESSAGE_OUTCOMES,
  MESSAGE_REVIEW_CHECKLIST,
  RECOMMENDED_WORD_MAX,
  RECOMMENDED_WORD_MIN,
  type MessageOutcome,
} from "@/lib/recruiting-board/message-studio/types";
import type { MessageStudioController, SaveUiState } from "./useMessageStudio";
import { retainedPassportSharePaths } from "@/lib/recruiting-board/message-studio/passport-share-draft";

const OUTCOME_LABELS: Partial<Record<MessageOutcome, string>> = {
  sent_manually: "I sent it myself",
  questionnaire_completed: "I finished the questionnaire",
  follow_up_planned: "I planned a follow-up",
  response_received: "They replied",
  coach_requested_more_info: "Coach asked for more info",
  no_response: "No response yet",
  do_not_contact: "Do not contact again",
  wrong_contact_path: "Wrong contact path",
};

function saveLabel(state: SaveUiState): string {
  switch (state) {
    case "saving":
      return "Saving";
    case "saved":
      return "Saved";
    case "failed":
      return "Save failed";
    case "offline":
      return "Offline — changes not saved";
    case "conflict":
      return "Save conflict";
    default:
      return "";
  }
}

interface MessageComposerProps {
  studio: MessageStudioController;
  onReloadConflict: () => void;
}

export function MessageComposer({ studio, onReloadConflict }: MessageComposerProps) {
  const {
    selectedQueueItem,
    message,
    draft,
    updateDraft,
    insertApprovedPassportShare,
    toggleChecklist,
    detailLoading,
    detailError,
    creating,
    createFromScratch,
    openOrCreateMessage,
    saveState,
    saveError,
    localSafety,
    wordCount,
    canCopy,
    copyMessage,
    copyNotice,
    logOutcome,
    outcomeNotice,
    doNotUse,
    athleteContext,
  } = studio;

  if (!selectedQueueItem) {
    return (
      <GlassPanel className="flex min-h-[16rem] items-center justify-center">
        <p className="text-sm text-muted">Choose a school to start your message.</p>
      </GlassPanel>
    );
  }

  if (doNotUse || selectedQueueItem.doNotUse) {
    return (
      <GlassPanel className="space-y-2">
        <h2 className="font-display text-lg text-white">{selectedQueueItem.organizationName}</h2>
        <p className="text-sm text-red-200">
          This school is marked do not use. Message tools stay hidden until you change that on
          the board.
        </p>
      </GlassPanel>
    );
  }

  const messageIsForSchool = message?.targetId === selectedQueueItem.targetId;

  // A school with a saved message opens it on selection; offering a starter
  // (or the previous school's message) while it loads only flickers.
  if (detailLoading && selectedQueueItem.messageId && !messageIsForSchool) {
    return (
      <GlassPanel className="space-y-2" aria-busy="true">
        <h2 className="font-display text-lg text-white">{selectedQueueItem.organizationName}</h2>
        <p role="status" className="text-sm text-muted">
          Opening your saved message…
        </p>
      </GlassPanel>
    );
  }

  if (!message || !draft || !messageIsForSchool) {
    return (
      <GlassPanel className="space-y-4">
        <div>
          <h2 className="font-display text-lg text-white">
            {selectedQueueItem.organizationName}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {selectedQueueItem.contactReadinessLabel}
          </p>
          {selectedQueueItem.isPracticeOnly ? (
            <p className="mt-2 rounded-sm border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm text-amber-100">
              Practice draft only. You can write and get help, but you cannot copy or mark ready
              until a verified path exists.
            </p>
          ) : null}
        </div>
        {detailError ? <p className="text-sm text-red-300">{detailError}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={creating || detailLoading}
            onClick={() => void openOrCreateMessage()}
            className="min-h-11 rounded-sm bg-gold/20 px-4 text-sm font-medium text-gold transition hover:bg-gold/30 disabled:opacity-50"
          >
            {selectedQueueItem.hasEngineDraft ? "Open starter message" : "Start message"}
          </button>
          {!selectedQueueItem.hasEngineDraft && selectedQueueItem.actionable ? (
            <button
              type="button"
              disabled={creating || detailLoading}
              onClick={() => void createFromScratch()}
              className="min-h-11 rounded-sm border border-white/15 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10 disabled:opacity-50"
            >
              Create a message from scratch
            </button>
          ) : null}
        </div>
      </GlassPanel>
    );
  }

  const isPractice = message.isPracticeDraft || selectedQueueItem.isPracticeOnly;
  const destinationUrl =
    studio.actionablePath?.destinationUrl ?? selectedQueueItem.destinationUrl;
  const retainedShareUrls = retainedPassportSharePaths(
    draft.body,
    athleteContext?.approvedPassportShareUrl,
  );

  return (
    <GlassPanel className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-display text-lg text-white">{message.organizationName}</h2>
          <p className="mt-1 text-xs text-muted">{selectedQueueItem.contactReadinessLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isPractice ? (
            <span className="rounded-sm bg-amber-500/15 px-2 py-1 text-[10px] uppercase tracking-wider text-amber-100">
              Practice draft
            </span>
          ) : null}
          <span
            className={cn(
              "rounded-sm px-2 py-1 text-[10px] uppercase tracking-wider",
              saveState === "saved" && "bg-emerald-500/15 text-emerald-100",
              saveState === "saving" && "bg-white/10 text-muted",
              (saveState === "failed" || saveState === "conflict") &&
                "bg-red-500/15 text-red-200",
              saveState === "offline" && "bg-amber-500/15 text-amber-100",
            )}
            aria-live="polite"
          >
            {saveLabel(saveState) || "—"}
          </span>
        </div>
      </div>

      {isPractice ? (
        <p className="rounded-sm border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm text-amber-100">
          Practice drafts cannot be copied or marked ready to copy. Use them to practice writing
          only.
        </p>
      ) : (
        <p className="rounded-sm border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-sm text-amber-100">
          Athlete Houze never sends recruiting messages. Copy one message, then send it yourself.
        </p>
      )}

      {saveState === "conflict" ? (
        <div className="space-y-2 rounded-sm border border-red-500/30 bg-red-500/5 px-3 py-2">
          <p className="text-sm text-red-200">
            {saveError ?? "This message changed elsewhere."}
          </p>
          <button
            type="button"
            onClick={onReloadConflict}
            className="min-h-11 text-sm text-gold underline"
          >
            Reload latest version
          </button>
        </div>
      ) : null}
      {saveState === "failed" && saveError ? (
        <p className="text-sm text-red-300">{saveError}</p>
      ) : null}

      <div className="grid gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-muted">Subject</span>
          <HydrationSafeInput
            value={draft.subject}
            onValue={(subject) => updateDraft({ subject })}
            className="min-h-11 w-full rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white outline-none focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/60"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-muted">Greeting</span>
          <HydrationSafeInput
            value={draft.greeting}
            onValue={(greeting) => updateDraft({ greeting })}
            placeholder="Coach last name or recruiting staff"
            className="min-h-11 w-full rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white outline-none focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/60"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-muted">
            Message body
          </span>
          <HydrationSafeTextarea
            value={draft.body}
            onValue={(body) => updateDraft({ body })}
            rows={12}
            className="min-h-[12rem] w-full rounded-sm border border-white/15 bg-black/30 p-3 text-base leading-relaxed text-white/90 outline-none focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/60 sm:text-sm"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-muted">Closing</span>
          <HydrationSafeTextarea
            value={draft.closing}
            onValue={(closing) => updateDraft({ closing })}
            rows={3}
            className="min-h-[4rem] w-full rounded-sm border border-white/15 bg-black/30 p-3 text-sm leading-relaxed text-white/90 outline-none focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/60"
          />
        </label>
      </div>

      <p className="text-xs text-muted">
        Word count: {wordCount} (aim for about {RECOMMENDED_WORD_MIN}–{RECOMMENDED_WORD_MAX})
      </p>

      {localSafety?.issues.length ? (
        <ul className="space-y-1 rounded-sm border border-red-500/25 bg-red-500/5 px-3 py-2 text-sm text-red-200">
          {localSafety.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}
      {localSafety?.warnings.length ? (
        <ul className="space-y-1 rounded-sm border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-100/90">
          {localSafety.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}

      <div className="space-y-2 rounded-sm border border-white/10 bg-black/20 p-3">
        <p className="text-xs font-medium uppercase tracking-wider text-gold">
          Passport share
        </p>
        {athleteContext?.approvedPassportShareUrl ? (
          <button
            type="button"
            onClick={() => {
              void insertApprovedPassportShare();
            }}
            className="min-h-11 rounded-sm border border-gold/40 bg-gold/10 px-4 text-sm font-medium text-gold transition hover:bg-gold/20"
          >
            Insert Passport link
          </button>
        ) : athleteContext?.passportShareReviewRequired ? (
          <p className="text-sm text-amber-200" role="status">
            Review required before sharing. Studio will not insert a coach or
            recruiter Passport link until a reviewer approves the exact proof.
          </p>
        ) : (
          <p className="text-sm text-muted">
            Create a published coach or recruiter Passport share first. Studio
            only inserts an owned, unexpired, unrevoked link — not a pasted
            token.
          </p>
        )}
        <p className="text-xs text-muted">
          Revoking a share stops the public page. It cannot recall a message
          already sent.
        </p>
        {retainedShareUrls.length > 0 ? (
          <p className="text-sm text-amber-200" role="status">
            This draft still contains a Passport link that is no longer the
            active share. Replace it before you copy. Already copied text cannot
            be erased remotely, but that URL no longer opens the Passport.
          </p>
        ) : null}
      </div>

      <section className="space-y-3 rounded-sm border border-white/10 bg-black/20 p-3">
        <h3 className="text-xs font-medium uppercase tracking-wider text-gold">
          Before you copy
        </h3>
        <ul className="space-y-2">
          {MESSAGE_REVIEW_CHECKLIST.map((item) => (
            <li key={item.id}>
              <label className="flex min-h-11 items-start gap-3 text-sm text-white/90">
                <input
                  type="checkbox"
                  checked={draft.checklist[item.id]}
                  onChange={() => toggleChecklist(item.id)}
                  disabled={isPractice}
                  className="mt-0.5 h-11 w-11 shrink-0 accent-gold"
                />
                <span>{item.label}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-3">
        {!isPractice ? (
          <button
            type="button"
            disabled={!canCopy}
            onClick={() => void copyMessage()}
            className="min-h-11 rounded-sm bg-gold/20 px-4 text-sm font-medium text-gold transition hover:bg-gold/30 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Copy final message
          </button>
        ) : (
          <p className="text-sm text-amber-100">
            Copy is locked for practice drafts.
          </p>
        )}

        {copyNotice ? (
          <div className="space-y-2 rounded-sm border border-emerald-500/25 bg-emerald-500/5 px-3 py-2">
            <p className="text-sm text-emerald-100">{copyNotice}</p>
            {destinationUrl ? (
              <p className="break-all text-xs text-muted">
                Official path (open yourself — never pasted into your message):{" "}
                <a
                  href={destinationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gold underline"
                >
                  {destinationUrl}
                </a>
              </p>
            ) : null}
          </div>
        ) : null}

        {!isPractice && destinationUrl && !copyNotice ? (
          <p className="break-all text-xs text-muted">
            Destination stays separate from your message body.{" "}
            <a
              href={destinationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gold underline"
            >
              Open official path
            </a>
          </p>
        ) : null}
      </div>

      {!isPractice ? (
        <section className="space-y-2 border-t border-white/10 pt-4">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted">
            After you send
          </h3>
          <div className="flex flex-wrap gap-2">
            {(
              [
                "sent_manually",
                "questionnaire_completed",
                "follow_up_planned",
                "response_received",
              ] as MessageOutcome[]
            ).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => void logOutcome(id)}
                className="min-h-11 rounded-sm border border-white/15 bg-white/5 px-3 text-xs text-white/90 transition hover:bg-white/10"
              >
                {OUTCOME_LABELS[id] ?? id}
              </button>
            ))}
          </div>
          {outcomeNotice ? <p className="text-xs text-muted">{outcomeNotice}</p> : null}
          <p className="sr-only">
            Outcomes available: {MESSAGE_OUTCOMES.join(", ")}
          </p>
        </section>
      ) : null}
    </GlassPanel>
  );
}
