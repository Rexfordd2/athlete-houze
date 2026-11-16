import Link from "next/link";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import {
  AwaitingOthersList,
  NextStepCard,
} from "@/components/next-step/NextStepCard";
import type { AthleteOverviewModel } from "@/lib/athlete-experience";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";
import type { AutopilotActionRow } from "@/lib/autopilot/create-actions-from-plan";
import type { NextStepModel } from "@/lib/next-step/types";

interface AthleteOverviewHomeProps {
  model: AthleteOverviewModel;
  /** The shared decision. Autopilot renders this same step. */
  nextStep: NextStepModel;
  /** The saved Autopilot row behind the step, when there is one. */
  nextStepAction?: AutopilotActionRow | null;
  /** This athlete's Proof Sprint case, when one exists. */
  serviceCase?: { title: string; reason: string; href: string } | null;
  /** Whether this viewer may write for this athlete. */
  canWrite: boolean;
  canReview?: boolean;
  /**
   * True only before a board, saved action, case, or reviewer exists.
   * The weekly queue stays visible on every return visit.
   */
  singleFirstAction?: boolean;
}

/**
 * Home is a thin projection of one shared decision — the next step with its
 * reason and a direct way to do it. It is not a second recommender, and it
 * does not restate the tool menu.
 */
export function AthleteOverviewHome({
  model,
  nextStep,
  nextStepAction = null,
  serviceCase = null,
  canWrite,
  canReview = false,
  singleFirstAction = false,
}: AthleteOverviewHomeProps) {
  /*
   * The case page is not in the tool menu, and blocking recruiting work can
   * outrank the case as the emphasized step, so Home keeps a way in.
   */
  const showServiceCase =
    serviceCase !== null &&
    !nextStep.step?.id.startsWith("sprint:") &&
    !nextStep.awaiting.some((item) => item.id.startsWith("sprint:"));
  /*
   * Supporting recruiting items, minus anything the emphasized card already
   * shows. The queue is context, not a second copy of "Do this next".
   */
  const alsoQueued = model.primaryActions
    .filter((action) => action.href !== nextStep.step?.href)
    .slice(0, 2);

  return (
    <div className="space-y-6 overflow-x-hidden" data-athlete-overview="true">
      <header className="space-y-1">
        <p className="font-hud text-[10px] uppercase tracking-[0.25em] text-gold">
          Home
        </p>
        <h1 className="font-display text-2xl text-white sm:text-3xl">
          {model.athleteDisplayName}
        </h1>
        <p className="text-sm text-muted">
          Recruiting stage:{" "}
          <span className="text-white">{model.recruitingStage}</span>
        </p>
      </header>

      {/*
        A load failure is shown as a banner rather than replacing the
        suggestion, so the athlete still sees a real recovery action and is
        never told their saved work is missing.
      */}
      {model.loadError ? (
        <AthleteSurfaceState
          kind="server-error"
          title="Some of your board data could not load"
          body={`${model.loadError} This is a load failure, not a missing profile — nothing was deleted or reset.`}
        >
          <Link
            href="/dashboard"
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Retry
          </Link>
        </AthleteSurfaceState>
      ) : null}

      {nextStep.step ? (
        <NextStepCard
          step={nextStep.step}
          action={nextStepAction}
          canWrite={canWrite}
          canReview={canReview}
          eyebrow={singleFirstAction ? "Start here" : "Do this next"}
        />
      ) : (
        <AthleteSurfaceState
          kind="empty"
          title="Nothing is waiting on you right now"
          body="No action is outstanding. Open Recruiting FitMap to research programs, or check the Athlete Graph for evidence you could add."
        >
          <Link
            href={RECRUITING_FITMAP_PATH}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Open Recruiting FitMap
          </Link>
        </AthleteSurfaceState>
      )}

      {alsoQueued.length > 0 && !singleFirstAction ? (
        <section aria-labelledby="home-queued-heading" className="space-y-2">
          <h2
            id="home-queued-heading"
            className="font-hud text-[10px] uppercase tracking-[0.22em] text-muted"
          >
            Also queued
          </h2>
          <ul className="space-y-2">
            {alsoQueued.map((action) => (
              <li
                key={action.id}
                className="rounded-sm border border-white/10 bg-white/[0.03] p-3"
              >
                <p className="text-sm font-medium text-white">{action.title}</p>
                <p className="mt-0.5 text-xs leading-snug text-muted">
                  {action.reason}
                </p>
                {action.href ? (
                  <Link
                    href={action.href}
                    prefetch={false}
                    className="mt-2 inline-flex min-h-11 items-center font-hud text-[10px] uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                  >
                    Open
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {showServiceCase && serviceCase ? (
        <section
          aria-labelledby="home-service-case-heading"
          className="space-y-1 rounded-sm border border-white/10 bg-white/[0.03] p-3"
          data-home-service-case
        >
          <h2
            id="home-service-case-heading"
            className="font-hud text-[10px] uppercase tracking-[0.22em] text-muted"
          >
            Your Proof Sprint
          </h2>
          <p className="text-sm font-medium text-white">{serviceCase.title}</p>
          <p className="text-xs leading-snug text-muted">{serviceCase.reason}</p>
          <Link
            href={serviceCase.href}
            prefetch={false}
            className="inline-flex min-h-11 items-center font-hud text-[10px] uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Open Proof Sprint
          </Link>
        </section>
      ) : null}

      <AwaitingOthersList items={nextStep.awaiting} />
    </div>
  );
}
