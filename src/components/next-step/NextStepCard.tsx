import Link from "next/link";
import { AutopilotActionButtons } from "@/components/dashboard/AutopilotActionButtons";
import { EcosystemHandoffCard } from "@/components/ecosystem-handoff/EcosystemHandoffCard";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { HydratedTimestamp } from "@/components/ui/HydratedTimestamp";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import type { DevelopmentHistoryEntry } from "@/lib/ecosystem-handoff/types";
import type { AwaitingOthers, NextStep } from "@/lib/next-step/types";
import {
  NEXT_STEP_KIND_LABELS,
  nextStepKind,
  stepLeavesAthleteHouze,
} from "@/lib/next-step/types";

/**
 * The one emphasized next step, rendered identically on Home and Autopilot.
 *
 * The previous Autopilot section showed a title and description with no way to
 * act on them. Here the emphasized block always carries a direct control: the
 * originating tool for recruiting and sprint work, and a real completion
 * control for a saved Autopilot action.
 */
export function NextStepCard({
  step,
  action,
  canWrite,
  mutationsEnabled = true,
  canReview = false,
  developmentHistory = [],
}: {
  step: NextStep;
  /** The saved row behind `step`, when the step is an Autopilot action. */
  action?: AutopilotActionRow | null;
  /**
   * Linked development history. Shown when this step is not itself the
   * handoff card, so a finished measurement stays visible after refresh.
   */
  developmentHistory?: readonly DevelopmentHistoryEntry[];
  /**
   * Whether this viewer may write for this athlete. A role-limited viewer is
   * offered the link only — never a mutation control that would predictably
   * fail authorization.
   */
  canWrite: boolean;
  mutationsEnabled?: boolean;
  canReview?: boolean;
}) {
  const kind = nextStepKind(step);
  const leavesHouze = stepLeavesAthleteHouze(step);
  const doneWhen =
    action?.expectedOutcome?.trim() ||
    (step.blocking
      ? "This is complete when the required review or missing input is finished."
      : "This is complete when you have done the action and saved it. Copying a draft is not sending a message.");

  return (
    <GlassPanel
      className="space-y-4 border border-gold/30 bg-gold/5 p-4 sm:p-6"
      data-next-step-id={step.id}
      data-next-step-tier={step.tier}
      data-next-step-kind={kind}
      data-autopilot-action-id={action?.id ?? step.autopilotActionId ?? undefined}
      data-autopilot-action-status={action?.status}
      data-autopilot-action-key={action?.actionKey}
    >
      <div className="space-y-2">
        <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
          Do this next
        </p>
        <p className="font-hud text-[10px] uppercase tracking-[0.18em] text-electric">
          {NEXT_STEP_KIND_LABELS[kind]}
        </p>
        {/*
          An outbound task's own card carries the product, task, reason, and
          done-when. Repeating them here would state the same thing twice and
          risk the two copies drifting apart.
        */}
        {leavesHouze ? null : (
          <>
            <h2 className="font-display text-xl text-white sm:text-2xl">
              {step.title}
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-white/85">
              {step.reason}
            </p>
            {action?.whyItMatters ? (
              <p className="max-w-2xl text-sm leading-relaxed text-white/70">
                Why this matters: {action.whyItMatters}
              </p>
            ) : null}
            <p className="text-xs text-muted">
              Done when: {doneWhen}
            </p>
          </>
        )}
        <p className="text-xs text-muted">
          {step.dueAt ? (
            <>
              Due <HydratedTimestamp instant={step.dueAt} style="date" />
              {step.estimatedEffort || step.blocking ? " · " : null}
            </>
          ) : null}
          {[step.estimatedEffort, step.blocking ? "Needed before the next step" : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      {/*
        The five answers reach the athlete before the control that takes them
        away. The card owns its own launch and self-report controls, so this
        branch renders no Houze link beside it — a second button would suggest
        the step can also be finished in here, which it cannot.
      */}
      {leavesHouze ? (
        <EcosystemHandoffCard
          handoff={step.handoff!}
          canSelfReport={canWrite}
        />
      ) : (
        <>
        {developmentHistory.length > 0 ? (
          <ul className="space-y-1 text-sm text-white/75" data-development-history="true">
            {developmentHistory.map((entry) => (
              <li key={entry.id} data-history-standing={entry.standing} className="break-words">
                {entry.label} · {entry.observedAt.slice(0, 10)} ·{" "}
                {entry.standing === "verified" ? "Verified" : "Stale"}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={step.href}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm border border-gold/50 bg-gold/20 px-5 py-2.5 font-hud text-xs uppercase tracking-wider text-gold transition hover:bg-gold/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            {step.ctaLabel}
          </Link>
        </div>
        </>
      )}

      {/*
        A saved Autopilot action can be finished here rather than only opened.
        Gated on write authority so a coach or trainer is not shown a control
        that would fail.
      */}
      {action && canWrite ? (
        <AutopilotActionButtons
          action={action}
          mutationsEnabled={mutationsEnabled}
          canReview={canReview}
        />
      ) : null}
    </GlassPanel>
  );
}

/**
 * Work that is progressing but is somebody else's turn.
 *
 * Kept out of the emphasized section on purpose: an item waiting on a reviewer
 * is not something the athlete can execute, so presenting it as "Do this next"
 * would be telling them to do nothing.
 */
export function AwaitingOthersList({
  items,
}: {
  items: readonly AwaitingOthers[];
}) {
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="awaiting-others-heading" className="space-y-2">
      <h2
        id="awaiting-others-heading"
        className="font-hud text-[10px] uppercase tracking-[0.22em] text-muted"
      >
        Waiting on someone else
      </h2>
      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.id}
            data-autopilot-action-id={
              item.id.startsWith("autopilot:")
                ? item.id.slice("autopilot:".length)
                : undefined
            }
            data-autopilot-action-status={
              item.id.startsWith("autopilot:") ? "submitted" : undefined
            }
            className="rounded-sm border border-white/10 bg-white/[0.03] p-3"
          >
            <p className="text-sm font-medium text-white">{item.title}</p>
            <p className="mt-0.5 text-xs leading-snug text-muted">
              {item.reason}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
