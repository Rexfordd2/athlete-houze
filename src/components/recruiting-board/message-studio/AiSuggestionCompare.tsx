"use client";

import type { AiAssistSuggestion } from "@/lib/recruiting-board/message-studio/types";

interface AiSuggestionCompareProps {
  currentSubject: string;
  currentBody: string;
  suggestion: AiAssistSuggestion;
  busy?: boolean;
  onAccept: () => void;
  onKeep: () => void;
  onTryAgain: () => void;
}

export function AiSuggestionCompare({
  currentSubject,
  currentBody,
  suggestion,
  busy,
  onAccept,
  onKeep,
  onTryAgain,
}: AiSuggestionCompareProps) {
  return (
    <div className="space-y-4 rounded-sm border border-gold/20 bg-black/20 p-3">
      <div>
        <h3 className="text-sm font-medium text-gold">Review suggestion</h3>
        <p className="mt-1 text-xs text-muted">{suggestion.summaryOfChanges}</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="space-y-2 rounded-sm border border-white/10 bg-black/25 p-3">
          <h4 className="text-[10px] font-hud uppercase tracking-wider text-muted">Current</h4>
          <p className="text-xs font-medium text-white/80">
            Subject: {currentSubject || "(none)"}
          </p>
          <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-white/75">
            {currentBody || "(empty)"}
          </pre>
        </section>
        <section className="space-y-2 rounded-sm border border-gold/25 bg-gold/5 p-3">
          <h4 className="text-[10px] font-hud uppercase tracking-wider text-gold">Suggested</h4>
          <p className="text-xs font-medium text-white/90">
            Subject: {suggestion.revisedSubject || "(none)"}
          </p>
          <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-white/85">
            {suggestion.revisedBody || "(empty)"}
          </pre>
        </section>
      </div>

      {suggestion.safetyWarnings.length > 0 ? (
        <ul className="space-y-1 text-xs text-amber-100">
          {suggestion.safetyWarnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      {suggestion.missingFacts.length > 0 ? (
        <ul className="space-y-1 text-xs text-muted">
          {suggestion.missingFacts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      ) : null}
      {suggestion.recommendedNextStep ? (
        <p className="text-xs text-white/70">{suggestion.recommendedNextStep}</p>
      ) : null}

      <div className="grid grid-cols-2 gap-2 text-[10px] uppercase tracking-wider text-muted sm:grid-cols-4">
        <div>
          <p>Recruiter scan</p>
          <p className="mt-0.5 text-sm normal-case text-white/85">
            {suggestion.recruiterReadabilityScore ?? "—"}
          </p>
        </div>
        <div>
          <p>Personal</p>
          <p className="mt-0.5 text-sm normal-case text-white/85">
            {suggestion.personalizationScore ?? "—"}
          </p>
        </div>
        <div>
          <p>Evidence</p>
          <p className="mt-0.5 text-sm normal-case text-white/85">
            {suggestion.evidenceScore ?? "—"}
          </p>
        </div>
        <div>
          <p>Quality</p>
          <p className="mt-0.5 text-sm normal-case text-white/85">
            {suggestion.qualityOverallScore ?? "—"}
          </p>
        </div>
      </div>

      {suggestion.factsUsedReadable?.length ? (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted">Facts used</p>
          <ul className="mt-1 space-y-1 text-xs text-white/75">
            {suggestion.factsUsedReadable.slice(0, 8).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-xs text-muted">This should still sound like you. Accept only if you approve.</p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onAccept}
          className="min-h-11 rounded-sm bg-gold/20 px-4 text-sm font-medium text-gold transition hover:bg-gold/30 disabled:opacity-50"
        >
          Accept suggestion
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onKeep}
          className="min-h-11 rounded-sm border border-white/15 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10 disabled:opacity-50"
        >
          Keep my version
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onTryAgain}
          className="min-h-11 rounded-sm border border-white/15 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10 disabled:opacity-50"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
