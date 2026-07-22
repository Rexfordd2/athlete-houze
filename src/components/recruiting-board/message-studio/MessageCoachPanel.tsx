"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import type { AiAssistOperation } from "@/lib/recruiting-board/message-studio/types";
import { AiSuggestionCompare } from "./AiSuggestionCompare";
import type { MessageStudioController } from "./useMessageStudio";

const AI_ACTIONS: Array<{ id: AiAssistOperation; label: string }> = [
  { id: "help_start", label: "Help me start" },
  { id: "improve", label: "Improve this" },
  { id: "more_personal", label: "More personal" },
  { id: "strengthen_fit", label: "Strengthen fit" },
  { id: "shorter", label: "Make shorter" },
  { id: "more_natural", label: "More natural" },
  { id: "more_confident", label: "More confident" },
  { id: "parent_friendly", label: "Parent-friendly" },
  { id: "improve_subject", label: "Improve subject" },
  { id: "add_verified_links", label: "Add verified links" },
  { id: "check_missing", label: "Check missing info" },
  { id: "check_risky_claims", label: "Check risky claims" },
];

interface MessageCoachPanelProps {
  studio: MessageStudioController;
}

export function MessageCoachPanel({ studio }: MessageCoachPanelProps) {
  const {
    message,
    draft,
    athleteContext,
    targetContext,
    missingFacts,
    localSafety,
    versions,
    aiAvailable,
    assistLoading,
    assistError,
    pendingSuggestion,
    runAssist,
    acceptSuggestion,
    keepCurrent,
    tryAgainAssist,
    restoreVersion,
    aiUnavailableMessage,
  } = studio;

  if (!message || !draft) {
    return (
      <GlassPanel className="space-y-2">
        <h2 className="font-display text-lg text-white">AI Message Coach</h2>
        <p className="text-sm text-muted">
          Open or create a message to see fit facts, safety checks, and writing help.
        </p>
      </GlassPanel>
    );
  }

  return (
    <div className="space-y-4">
      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Why this school fits</h2>
        {targetContext?.verifiedFitExplanation ? (
          <p className="text-sm leading-relaxed text-white/85">
            {targetContext.verifiedFitExplanation}
          </p>
        ) : (
          <p className="text-sm text-muted">No verified fit note yet. Keep it honest and specific.</p>
        )}
        <dl className="grid gap-2 text-xs text-muted">
          <div>
            <dt className="uppercase tracking-wider">Level</dt>
            <dd className="mt-0.5 text-white/80">{targetContext?.readableLevel ?? "—"}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-wider">Contact path</dt>
            <dd className="mt-0.5 text-white/80">
              {targetContext?.contactReadinessStatus ?? "—"}
            </dd>
          </div>
        </dl>
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Your facts</h2>
        <ul className="space-y-1.5 text-sm text-white/85">
          {athleteContext?.displayName ? <li>Name: {athleteContext.displayName}</li> : null}
          {athleteContext?.position ? <li>Position: {athleteContext.position}</li> : null}
          {athleteContext?.graduationYear ? (
            <li>Grad year: {athleteContext.graduationYear}</li>
          ) : null}
          {athleteContext?.gpaOrBand ? <li>GPA: {athleteContext.gpaOrBand}</li> : null}
          {athleteContext?.filmUrl ? (
            <li className="break-all">Film: {athleteContext.filmUrl}</li>
          ) : null}
          {athleteContext?.profileUrl ? (
            <li className="break-all">Profile: {athleteContext.profileUrl}</li>
          ) : null}
          {!athleteContext?.displayName &&
          !athleteContext?.position &&
          !athleteContext?.graduationYear ? (
            <li className="text-muted">Add athlete facts in your board intake when you can.</li>
          ) : null}
        </ul>
        {missingFacts.length > 0 ? (
          <div className="rounded-sm border border-amber-500/25 bg-amber-500/5 px-3 py-2">
            <p className="text-xs font-medium uppercase tracking-wider text-amber-100">
              Missing info
            </p>
            <ul className="mt-1 space-y-1 text-sm text-amber-100/90">
              {missingFacts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Safety</h2>
        {localSafety?.ok ? (
          <p className="text-sm text-emerald-100">No blocking safety issues right now.</p>
        ) : (
          <ul className="space-y-1 text-sm text-red-200">
            {(localSafety?.issues ?? []).map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
        {(localSafety?.warnings ?? []).length > 0 ? (
          <ul className="space-y-1 text-xs text-amber-100/90">
            {localSafety!.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        ) : null}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">AI Message Coach</h2>
        {!aiAvailable ? (
          <p className="text-sm text-amber-100">{aiUnavailableMessage}</p>
        ) : (
          <p className="text-xs text-muted">
            Suggestions stay in a compare view until you accept them. Nothing sends for you.
          </p>
        )}
        {assistError ? <p className="text-sm text-amber-100">{assistError}</p> : null}

        {pendingSuggestion ? (
          <AiSuggestionCompare
            currentSubject={draft.subject}
            currentBody={draft.body}
            suggestion={pendingSuggestion.suggestion}
            busy={assistLoading}
            onAccept={() => void acceptSuggestion()}
            onKeep={keepCurrent}
            onTryAgain={() => void tryAgainAssist()}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            {AI_ACTIONS.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={!aiAvailable || assistLoading}
                onClick={() => void runAssist(action.id)}
                className={cn(
                  "min-h-10 rounded-sm border border-white/15 bg-white/5 px-3 text-xs text-white/90 transition hover:bg-white/10",
                  "disabled:cursor-not-allowed disabled:opacity-40",
                )}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
        {assistLoading && !pendingSuggestion ? (
          <p className="text-xs text-muted">Working on a suggestion…</p>
        ) : null}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Version history</h2>
        {versions.length === 0 ? (
          <p className="text-sm text-muted">No saved versions yet.</p>
        ) : (
          <ul className="max-h-48 space-y-2 overflow-y-auto">
            {versions.map((v) => (
              <li
                key={v.id}
                className="flex items-center justify-between gap-2 rounded-sm border border-white/10 bg-black/20 px-2.5 py-2"
              >
                <div>
                  <p className="text-xs text-white/85">Version {v.versionNumber}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted">
                    {v.changeSource.replaceAll("_", " ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void restoreVersion(v.versionNumber)}
                  className="min-h-9 shrink-0 text-xs text-gold underline"
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  );
}
