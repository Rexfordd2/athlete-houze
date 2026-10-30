"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
/*
 * Imported from the leaf modules rather than the package barrel. The barrel also
 * re-exports launch-URL resolution, which reads deployment configuration and has
 * no business in a client bundle.
 */
import { trackEcosystemHandoffEvent } from "@/lib/ecosystem-handoff/analytics";
import {
  HANDOFF_ACTOR_LABELS,
  HANDOFF_CONNECTION_LABELS,
  HANDOFF_FRESHNESS_LABELS,
  isLaunchable,
  selfReportCompletesHouzeWork,
  type EcosystemHandoff,
} from "@/lib/ecosystem-handoff/types";

/**
 * One outbound task card.
 *
 * Renders the External Task Handoff Contract in the order an athlete reads it:
 * product, why this now, the task, done when, connection, what comes back, then
 * the control. The control is last on purpose — the five answers are above it,
 * so nobody can reach the button without having passed the explanation.
 *
 * Client component because three of the four tracked events are behavioural
 * (viewed, opened, returned) and the self-report control is interactive.
 *
 * Layout notes for 390 / 768 / 1440: there is no fixed width anywhere, the
 * control row wraps, and the long prose fields use `break-words` so a provider
 * name or a pasted value cannot push the card wider than its column.
 */
export function EcosystemHandoffCard({
  handoff,
  className,
  /**
   * Whether the athlete may record a self report. A coach or trainer viewing
   * this athlete is shown the explanation but not a control that speaks for
   * them.
   */
  canSelfReport = true,
}: {
  handoff: EcosystemHandoff;
  className?: string;
  canSelfReport?: boolean;
}) {
  const launchable = isLaunchable(handoff);
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const [selfReported, setSelfReported] = useState(false);
  const returnRecorded = useRef(false);

  useEffect(() => {
    trackEcosystemHandoffEvent("ecosystem_handoff_viewed", handoff);
  }, [handoff]);

  /*
   * A return is "the athlete came back to this tab after opening the task". It
   * is deliberately *only* a navigation fact: it records that they returned, and
   * nothing about it is treated as evidence the task was finished.
   */
  useEffect(() => {
    if (openedAt === null || returnRecorded.current) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible" || returnRecorded.current) return;
      returnRecorded.current = true;
      trackEcosystemHandoffEvent("ecosystem_handoff_returned", handoff);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [handoff, openedAt]);

  const onOpen = useCallback(() => {
    trackEcosystemHandoffEvent("ecosystem_handoff_opened", handoff);
    setOpenedAt(Date.now());
  }, [handoff]);

  const onMarkComplete = useCallback(() => {
    trackEcosystemHandoffEvent("ecosystem_task_marked_complete", handoff);
    setSelfReported(true);
  }, [handoff]);

  const connectionTone =
    handoff.connectionStatus === "connected"
      ? "text-emerald-300"
      : handoff.connectionStatus === "planned"
        ? "text-muted"
        : "text-amber-300";
  const observedLabel = formatObservedAt(handoff.evidence?.observedAt ?? null);

  return (
    <section
      aria-labelledby={`handoff-${handoff.id}-task`}
      data-ecosystem-handoff="true"
      data-handoff-id={handoff.id}
      data-handoff-provider={handoff.provider}
      data-handoff-task-type={handoff.taskType}
      data-handoff-connection={handoff.connectionStatus}
      data-handoff-launchable={launchable ? "true" : "false"}
      data-handoff-completion-evidence={handoff.completionEvidence}
      data-handoff-return-behavior={handoff.returnBehavior}
      className={cn(
        "space-y-3 overflow-hidden rounded-sm border border-electric/30 bg-electric/[0.04] p-4 sm:p-5",
        className,
      )}
    >
      <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-electric">
        {handoff.providerLabel}
      </p>

      <div className="space-y-1">
        <h3
          id={`handoff-${handoff.id}-task`}
          className="font-display text-lg leading-snug break-words text-white sm:text-xl"
        >
          {handoff.taskLabel}
        </h3>
        <p className="text-xs uppercase tracking-wider text-muted">
          A task in {handoff.providerLabel}, outside Athlete Houze
        </p>
      </div>

      <dl className="space-y-3 text-sm">
        <div className="space-y-0.5">
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Why this now
          </dt>
          <dd className="leading-relaxed break-words text-white/85">
            {handoff.reason}
          </dd>
        </div>

        {handoff.evidence ? (
          <div className="space-y-0.5" data-handoff-evidence="true">
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Evidence
            </dt>
            <dd className="leading-relaxed break-words text-white/85">
              <span data-handoff-evidence-source="true">{handoff.evidence.sourceLabel}</span>
              {" · "}
              <span data-handoff-evidence-date="true">{observedLabel}</span>
              {" · "}
              <span data-handoff-freshness={handoff.evidence.freshness}>
                {HANDOFF_FRESHNESS_LABELS[handoff.evidence.freshness]}
              </span>
              {" · "}
              <span data-handoff-actor={handoff.evidence.actor}>
                {HANDOFF_ACTOR_LABELS[handoff.evidence.actor]}
              </span>
              <span className="mt-1 block text-white/70">{handoff.evidence.uncertainty}</span>
            </dd>
          </div>
        ) : null}

        <div className="space-y-0.5">
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Done when
          </dt>
          <dd className="leading-relaxed break-words text-white/85">
            {handoff.completionDefinition}
            {handoff.estimatedTime ? (
              <span className="text-muted"> · about {handoff.estimatedTime}</span>
            ) : null}
            {handoff.timingNote ? (
              <span
                data-handoff-timing-note="true"
                className="mt-1 block text-white/70"
              >
                When: {handoff.timingNote}
              </span>
            ) : null}
          </dd>
        </div>

        <div className="space-y-0.5">
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Connection
          </dt>
          <dd className="leading-relaxed break-words">
            <span className={cn("font-medium", connectionTone)}>
              {HANDOFF_CONNECTION_LABELS[handoff.connectionStatus]}
            </span>
            <span className="text-white/70"> — {handoff.connectionDetail}</span>
          </dd>
        </div>

        <div className="space-y-0.5">
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            What comes back to Athlete Houze
          </dt>
          <dd className="leading-relaxed break-words text-white/85">
            {handoff.syncExplanation}
          </dd>
        </div>

        {handoff.verifiedHistory && handoff.verifiedHistory.length > 0 ? (
          <div className="space-y-0.5">
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Already on file
            </dt>
            <dd>
              <ul className="space-y-1" data-handoff-history="true">
                {handoff.verifiedHistory.map((entry) => (
                  <li
                    key={entry.id}
                    data-history-standing={entry.standing}
                    className="break-words text-white/75"
                  >
                    {entry.label} · {formatObservedAt(entry.observedAt)} ·{" "}
                    {entry.standing === "verified" ? "Verified" : "Stale"}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}

        <div className="space-y-0.5">
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            How you get back
          </dt>
          <dd className="leading-relaxed break-words text-white/70">
            {handoff.returnInstruction}
          </dd>
        </div>
      </dl>

      {/*
        Launchable and not-launchable are both complete states. An unconfigured
        or unavailable integration gets the manual fallback, never a dead button.
      */}
      <div className="flex flex-wrap items-center gap-3">
        {launchable ? (
          <a
            href={handoff.launchUrl!}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpen}
            data-handoff-open="true"
            className="inline-flex min-h-11 max-w-full items-center rounded-sm border border-electric/50 bg-electric/20 px-5 py-2.5 font-hud text-xs uppercase tracking-wider text-electric transition hover:bg-electric/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
          >
            Open task
          </a>
        ) : (
          <p
            data-handoff-manual-fallback="true"
            className="w-full rounded-sm border border-white/10 bg-white/[0.03] p-3 text-sm leading-relaxed break-words text-white/80"
          >
            <span className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              No link available — do this yourself:
            </span>{" "}
            {handoff.manualFallback}
          </p>
        )}

        {canSelfReport ? (
          <button
            type="button"
            onClick={onMarkComplete}
            disabled={selfReported}
            data-handoff-self-report="true"
            className="inline-flex min-h-11 max-w-full items-center rounded-sm border border-white/20 px-4 py-2.5 font-hud text-xs uppercase tracking-wider text-white/80 transition hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {selfReported ? "You marked this done" : "I finished this"}
          </button>
        ) : null}
      </div>

      {/*
        The honesty clause. `selfReportCompletesHouzeWork` is always false, so
        this note cannot drift out of step with what the app actually does.
      */}
      {selfReported && !selfReportCompletesHouzeWork(handoff) ? (
        <p
          data-handoff-self-report-note="true"
          className="rounded-sm border border-amber-300/25 bg-amber-300/[0.06] p-3 text-xs leading-relaxed break-words text-amber-100/90"
        >
          Noted — you told us you finished this. That is your own record, not
          confirmation that a result arrived.{" "}
          {handoff.completionEvidence === "linked_production_report"
            ? `Your next step here stays open until ${handoff.providerLabel} actually delivers a result linked to your account.`
            : `Athlete Houze cannot see inside ${handoff.providerLabel}, so nothing here is marked complete on its own.`}
        </p>
      ) : null}
    </section>
  );
}

function formatObservedAt(iso: string | null): string {
  if (!iso) return "No dated evidence";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "No dated evidence";
  return new Date(parsed).toISOString().slice(0, 10);
}
