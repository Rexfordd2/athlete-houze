"use client";

import { useMemo, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { HUMAN_REVIEW_DRAFT_LABEL } from "@/lib/athlete-houze/safety";
import {
  canCopyPersonalizedDraft,
  createEmptyPersonalizationChecks,
  DRAFT_COPY_ONLY_WARNING,
  formatDraftForEditing,
  PERSONALIZATION_CHECKLIST,
  type PersonalizationCheckState,
  validateEditedDraftForCopy,
} from "@/lib/recruiting-board/draft-personalization";
import {
  OUTREACH_NO_AUTO_SEND,
  OUTREACH_NO_BULK,
  OUTREACH_OUTCOME_OPTIONS,
} from "@/lib/recruiting-board/outreach-outcomes";
import type { OutreachDraft } from "@/lib/recruiting-board/types";
import { recruitingDraftElementId } from "@/lib/recruiting-board/next-best-action";
import { cn } from "@/lib/cn";

interface DraftCopyCardProps {
  draft: OutreachDraft;
  outreachUnlocked: boolean;
  draftHidden?: boolean;
  followUpDays?: number | null;
}

export function DraftCopyCard({
  draft,
  outreachUnlocked,
  draftHidden = false,
  followUpDays = null,
}: DraftCopyCardProps) {
  const [editedText, setEditedText] = useState(() =>
    formatDraftForEditing(draft.draftSubject, draft.draftBody),
  );
  const [checks, setChecks] = useState<PersonalizationCheckState>(() =>
    createEmptyPersonalizationChecks(),
  );
  const [copied, setCopied] = useState(false);
  const [loggedOutcome, setLoggedOutcome] = useState<string | null>(null);

  const safety = useMemo(() => validateEditedDraftForCopy(editedText), [editedText]);
  const checklistComplete = useMemo(
    () => PERSONALIZATION_CHECKLIST.every((item) => checks[item.id]),
    [checks],
  );
  const canCopy = canCopyPersonalizedDraft({
    outreachUnlocked,
    checks,
    editedText,
  });

  function toggleCheck(id: keyof PersonalizationCheckState) {
    setChecks((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleCopy() {
    if (!canCopy) return;
    try {
      await navigator.clipboard.writeText(editedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <GlassPanel id={recruitingDraftElementId(draft.id)} className="scroll-mt-24 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <h3 className="break-words font-display text-lg text-white">{draft.organizationName}</h3>
        <span className="rounded-sm bg-white/10 px-2 py-1 text-[10px] uppercase text-muted">
          {HUMAN_REVIEW_DRAFT_LABEL}
        </span>
      </div>

      <p className="rounded-sm border border-amber-500/25 bg-amber-500/5 px-3 py-2.5 text-sm leading-relaxed text-amber-100">
        {DRAFT_COPY_ONLY_WARNING}
      </p>
      <p className="sr-only">{OUTREACH_NO_AUTO_SEND}</p>
      <p className="sr-only">{OUTREACH_NO_BULK}</p>

      {draft.warnings && (
        <p className="text-sm leading-relaxed text-amber-200">{draft.warnings}</p>
      )}

      {followUpDays != null && followUpDays > 0 ? (
        <p className="text-xs text-muted" data-follow-up="true">
          Suggested follow-up window: about {followUpDays} day{followUpDays === 1 ? "" : "s"} after
          you send — still manual, never auto-sent.
        </p>
      ) : null}

      {draftHidden ? (
        <p className="text-xs text-red-200">
          This target is marked do not use on your board. Draft copy is hidden until you change the
          status after a fresh review.
        </p>
      ) : !outreachUnlocked ? (
        <p className="text-xs text-amber-200">
          Verify all Best 25 source links on the board before personalizing or copying drafts.
        </p>
      ) : (
        <>
          <section className="space-y-3 rounded-sm border border-white/10 bg-black/20 p-3">
            <h4 className="text-xs font-medium uppercase tracking-wider text-gold">
              Personalize before copy
            </h4>
            <ul className="space-y-2">
              {PERSONALIZATION_CHECKLIST.map((item) => (
                <li key={item.id}>
                  <label className="flex min-h-11 items-start gap-3 text-sm text-white/90">
                    <input
                      type="checkbox"
                      checked={checks[item.id]}
                      onChange={() => toggleCheck(item.id)}
                      className="mt-0.5 h-11 w-11 shrink-0 accent-gold"
                    />
                    <span>{item.label}</span>
                  </label>
                </li>
              ))}
            </ul>
            {!checklistComplete && (
              <p className="text-xs text-muted">
                Check each item after you personalize this draft in your own words.
              </p>
            )}
          </section>

          <section className="space-y-2">
            <label
              htmlFor={`draft-edit-${draft.id}`}
              className="text-xs font-medium uppercase tracking-wider text-muted"
            >
              Edit your draft
            </label>
            <textarea
              id={`draft-edit-${draft.id}`}
              value={editedText}
              onChange={(event) => setEditedText(event.target.value)}
              rows={10}
              className="min-h-[10rem] w-full rounded-sm border border-white/15 bg-black/30 p-3 text-base leading-relaxed text-white/90 outline-none focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/60 sm:text-sm"
            />
            <p className="text-xs text-muted">
              Copy uses this edited version only. Do not add private contact info or automated
              outreach links. Draft text is kept in this card until you leave the page.
            </p>
          </section>

          {!safety.ok && (
            <div className="space-y-1 rounded-sm border border-red-500/25 bg-red-500/5 p-3 text-xs text-red-100">
              {safety.issues.map((issue) => (
                <p key={issue}>{issue}</p>
              ))}
              {safety.bannedClaims.length > 0 && (
                <p>Flagged language: {safety.bannedClaims.join(", ")}</p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!canCopy}
            className={cn(
              "min-h-12 w-full rounded-sm border px-3 py-2.5 text-sm font-hud uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              canCopy
                ? "border-gold/40 bg-gold/10 text-gold hover:bg-gold/20"
                : "cursor-not-allowed border-white/10 bg-white/5 text-muted",
            )}
          >
            {copied
              ? "Copied — send it yourself through the path you verified"
              : canCopy
                ? "Copy draft"
                : checklistComplete
                  ? "Fix draft issues to copy"
                  : "Complete checklist to copy"}
          </button>

          <section
            className="space-y-2 rounded-sm border border-white/10 bg-black/20 p-3"
            aria-labelledby={`outcome-${draft.id}`}
            data-outcome-logging="true"
          >
            <h4
              id={`outcome-${draft.id}`}
              className="text-xs font-medium uppercase tracking-wider text-gold"
            >
              Log outcome (manual)
            </h4>
            <p className="text-xs text-muted">
              After you send outside Athlete Houze, mark what happened. Update the school status on
              the Recruiting Board to match.
            </p>
            <div className="flex flex-wrap gap-2">
              {OUTREACH_OUTCOME_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setLoggedOutcome(option.label)}
                  className={cn(
                    "min-h-11 rounded-sm border px-3 py-2 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                    loggedOutcome === option.label
                      ? "border-gold/40 bg-gold/10 text-gold"
                      : "border-white/15 bg-white/5 text-white/85",
                  )}
                >
                  <span className="font-medium">{option.label}</span>
                  <span className="mt-0.5 block text-[10px] text-muted">{option.hint}</span>
                </button>
              ))}
            </div>
            {loggedOutcome ? (
              <p className="text-xs text-emerald-200" role="status">
                Noted: {loggedOutcome}. Confirm the matching status on your Recruiting Board.
              </p>
            ) : null}
          </section>
        </>
      )}
    </GlassPanel>
  );
}
