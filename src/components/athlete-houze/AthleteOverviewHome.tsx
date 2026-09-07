import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import type { AthleteOverviewModel } from "@/lib/athlete-experience";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";

interface AthleteOverviewHomeProps {
  model: AthleteOverviewModel;
}

/**
 * Home is a thin projection of the Autopilot suggestion — one next action with
 * its reason and a direct way to do it. It is not a second recommender, and it
 * does not restate the tool menu.
 */
export function AthleteOverviewHome({ model }: AthleteOverviewHomeProps) {
  const [primaryAction, ...queuedActions] = model.primaryActions;
  const alsoQueued = queuedActions.slice(0, 2);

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

      {primaryAction ? (
        <GlassPanel className="space-y-4 border border-gold/30 bg-gold/5 p-4 sm:p-6">
          <div className="space-y-2">
            <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">
              Do this next
            </p>
            <h2 className="font-display text-xl text-white sm:text-2xl">
              {model.whatMattersNow}
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-white/85">
              {model.whyItMatters}
            </p>
            {model.whenDue ? (
              <p className="text-xs text-muted">
                Due <span className="text-white">{model.whenDue}</span>
              </p>
            ) : null}
          </div>
          {primaryAction.href ? (
            <Link
              href={primaryAction.href}
              prefetch={false}
              className="inline-flex min-h-11 items-center rounded-sm border border-gold/50 bg-gold/20 px-5 py-2.5 font-hud text-xs uppercase tracking-wider text-gold transition hover:bg-gold/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {primaryAction.title}
            </Link>
          ) : null}
        </GlassPanel>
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

      {alsoQueued.length > 0 ? (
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
    </div>
  );
}
