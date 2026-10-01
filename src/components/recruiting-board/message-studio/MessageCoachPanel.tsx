"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import type { AiAssistOperation } from "@/lib/recruiting-board/message-studio/types";
import { AiSuggestionCompare } from "./AiSuggestionCompare";
import type { MessageStudioController } from "./useMessageStudio";

const AI_ACTIONS: Array<{ id: AiAssistOperation; label: string }> = [
  { id: "help_start", label: "Build my first message" },
  { id: "explain_school_fit", label: "Why this school fits me" },
  { id: "explain_athlete_fit", label: "Why I fit this school" },
  { id: "recruiter_proof", label: "Recruiter-ready proof" },
  { id: "improve_subject", label: "Improve subject" },
  { id: "easier_scan", label: "Easier to scan" },
  { id: "more_personal", label: "More personal to school" },
  { id: "more_confident", label: "More confident" },
  { id: "sound_like_me", label: "Sound like me" },
  { id: "shorter", label: "Make shorter" },
  { id: "strengthen_cta", label: "Strengthen CTA" },
  { id: "prepare_follow_up", label: "Prepare follow-up" },
  { id: "prepare_update", label: "Athlete update" },
  { id: "check_risky_claims", label: "Check unsupported claims" },
  { id: "check_missing", label: "What’s missing" },
  { id: "recruiter_scan", label: "Recruiter notices first" },
  { id: "improve", label: "Improve this message" },
  { id: "strengthen_fit", label: "Strengthen fit" },
  { id: "add_verified_links", label: "Add verified links" },
  { id: "more_natural", label: "More natural" },
  { id: "parent_friendly", label: "Parent-friendly" },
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
    fitBrief,
    claimLedger,
    qualityRubric,
    recruiterQuickView,
    campaign,
  } = studio;

  if (!message || !draft) {
    return (
      <GlassPanel className="space-y-2">
        <h2 className="font-display text-lg text-white">Recruit Fit Desk</h2>
        <p className="text-sm text-muted">
          Choose a school to see fit evidence, proof, AI coaching, and campaign next steps.
        </p>
      </GlassPanel>
    );
  }

  return (
    <div className="space-y-4">
      <GlassPanel className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-lg text-white">Why this school may fit you</h2>
          {fitBrief ? (
            <span className="shrink-0 rounded-sm border border-white/15 px-2 py-1 text-[10px] uppercase tracking-wider text-gold">
              {fitBrief.fitTierLabel}
            </span>
          ) : null}
        </div>
        {fitBrief?.insufficientEvidenceMessage && fitBrief.whySchoolMayFit.length === 0 ? (
          <p className="text-sm text-amber-100">{fitBrief.insufficientEvidenceMessage}</p>
        ) : null}
        <ul className="space-y-2">
          {(fitBrief?.whySchoolMayFit ?? []).slice(0, 4).map((reason) => (
            <li
              key={reason.explanation}
              className="rounded-sm border border-white/10 bg-black/20 px-3 py-2 text-sm text-white/85"
            >
              <p>{reason.explanation}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-muted">
                Confidence: {reason.confidence}
                {reason.mayAppearInOutreach ? " · Safe to mention" : " · Research only"}
              </p>
            </li>
          ))}
        </ul>
        {!fitBrief?.whySchoolMayFit.length && !fitBrief?.insufficientEvidenceMessage ? (
          <p className="text-sm text-muted">
            {targetContext?.verifiedFitExplanation ??
              "No verified fit note yet. Keep it honest and specific."}
          </p>
        ) : null}
        {fitBrief?.evidenceGaps.length ? (
          <div className="rounded-sm border border-amber-500/25 bg-amber-500/5 px-3 py-2">
            <p className="text-xs font-medium uppercase tracking-wider text-amber-100">
              What remains unknown
            </p>
            <ul className="mt-1 space-y-1 text-sm text-amber-100/90">
              {fitBrief.evidenceGaps.slice(0, 5).map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <dl className="grid gap-2 text-xs text-muted">
          <div>
            <dt className="uppercase tracking-wider">Evidence confidence</dt>
            <dd className="mt-0.5 text-white/80">{fitBrief?.fitConfidence ?? "—"}</dd>
          </div>
          <div>
            <dt className="uppercase tracking-wider">Data freshness</dt>
            <dd className="mt-0.5 text-white/80">{fitBrief?.dataFreshness ?? "—"}</dd>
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
        <h2 className="font-display text-lg text-white">Why you may fit this program</h2>
        <ul className="space-y-2">
          {(fitBrief?.whyAthleteMayFit ?? []).slice(0, 4).map((reason) => (
            <li key={reason.explanation} className="text-sm text-white/85">
              {reason.explanation}
            </li>
          ))}
        </ul>
        {fitBrief?.claimsAllowedInMessage.length ? (
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">You may safely mention</p>
            <ul className="mt-1 space-y-1 text-sm text-emerald-100/90">
              {fitBrief.claimsAllowedInMessage.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {fitBrief?.claimsNotAllowed.length ? (
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Do not claim</p>
            <ul className="mt-1 space-y-1 text-sm text-red-200/90">
              {fitBrief.claimsNotAllowed.slice(0, 6).map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Prepare your proof</h2>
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
          {athleteContext?.verifiedMeasurables.map((item) => (
            <li key={item}>{item}</li>
          ))}
          {athleteContext?.verifiedAccomplishments.map((item) => (
            <li key={item}>{item}</li>
          ))}
          {athleteContext?.approvedPassportShareUrl ? (
            <li className="break-all">
              Approved Passport: {athleteContext.approvedPassportShareUrl}
            </li>
          ) : athleteContext?.passportShareReviewRequired ? (
            <li>Review required before sharing</li>
          ) : null}
        </ul>
        {missingFacts.length > 0 ? (
          <div className="rounded-sm border border-amber-500/25 bg-amber-500/5 px-3 py-2">
            <p className="text-xs font-medium uppercase tracking-wider text-amber-100">
              Missing high-value info
            </p>
            <ul className="mt-1 space-y-1 text-sm text-amber-100/90">
              {missingFacts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">
              Add it, skip it, or continue with a truthful message — never invent facts.
            </p>
          </div>
        ) : null}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Recruiter Quick View</h2>
        {recruiterQuickView ? (
          <dl className="grid gap-2 text-sm text-white/85">
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted">Athlete</dt>
              <dd>{recruiterQuickView.athleteName ?? "—"}</dd>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-muted">Grad year</dt>
                <dd>{recruiterQuickView.graduationYear ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-muted">Position</dt>
                <dd>{recruiterQuickView.position ?? "—"}</dd>
              </div>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted">Why this program</dt>
              <dd>{recruiterQuickView.whyThisProgram ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted">Next step</dt>
              <dd>{recruiterQuickView.requestedNextStep ?? "—"}</dd>
            </div>
            {recruiterQuickView.missingItems.length ? (
              <ul className="space-y-1 text-xs text-amber-100">
                {recruiterQuickView.missingItems.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            ) : null}
          </dl>
        ) : (
          <p className="text-sm text-muted">Write a draft to preview the 10-second recruiter scan.</p>
        )}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Facts used in this message</h2>
        {claimLedger?.factsUsedReadable.length ? (
          <ul className="space-y-1 text-sm text-white/85">
            {claimLedger.factsUsedReadable.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No mapped facts yet — start writing or use AI Coach.</p>
        )}
        {claimLedger?.blockedSentences.length ? (
          <p className="text-xs text-red-200">Blocked claim language detected — remove before copy.</p>
        ) : null}
      </GlassPanel>

      {qualityRubric ? (
        <GlassPanel className="space-y-3">
          <h2 className="font-display text-lg text-white">Message quality guidance</h2>
          <p className="text-sm text-white/85">
            Preparation score {qualityRubric.overall}/100 — not a recruitment probability.
          </p>
          {qualityRubric.massTemplateWarning ? (
            <p className="text-xs text-amber-100">
              This sounds like a mass message because the program-specific reason is missing.
            </p>
          ) : null}
          <ul className="space-y-1 text-xs text-muted">
            {qualityRubric.improvements.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </GlassPanel>
      ) : null}

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Campaign next step</h2>
        <p className="text-xs text-muted">
          Suggested timing only. You approve, copy, and send manually outside Athlete Houze.
        </p>
        {campaign?.avoidContact ? (
          <p className="text-sm text-amber-100">{campaign.avoidReason}</p>
        ) : (
          <ul className="space-y-2">
            {(campaign?.stages ?? [])
              .filter((s) => s.available || s.stage === campaign?.nextSuggestedStage)
              .slice(0, 4)
              .map((stage) => (
                <li
                  key={stage.stage}
                  className="rounded-sm border border-white/10 bg-black/20 px-3 py-2"
                >
                  <p className="text-sm text-white/90">{stage.label}</p>
                  <p className="text-xs text-muted">{stage.suggestedTiming}</p>
                  {stage.blockedReason ? (
                    <p className="mt-1 text-xs text-amber-100/90">{stage.blockedReason}</p>
                  ) : stage.available ? (
                    <p className="mt-1 text-xs text-emerald-100/90">{stage.generateHint}</p>
                  ) : null}
                </li>
              ))}
          </ul>
        )}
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
        <p className="text-xs text-muted">This should still sound like you.</p>
        <p className="text-xs text-muted">
          Limits: 8 assists per hour and 20 per day. One AI request at a time per message.
        </p>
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
                  "min-h-11 rounded-sm border border-white/15 bg-white/5 px-3 text-xs text-white/90 transition hover:bg-white/10",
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
                  className="min-h-11 shrink-0 text-xs text-gold underline"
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
