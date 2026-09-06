import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import type { AthleteOverviewModel } from "@/lib/athlete-experience";
import { RECRUITING_FITMAP_PATH } from "@/lib/athlete-houze/athlete-nav";

interface AthleteOverviewHomeProps {
  model: AthleteOverviewModel;
}

const MODULE_LINKS = [
  { href: "/dashboard/profile", label: "Profile" },
  { href: "/dashboard/athlete-graph", label: "Athlete Graph" },
  { href: "/dashboard/parent-summary", label: "Parent summary" },
  { href: "/dashboard/autopilot", label: "Autopilot" },
  { href: "/dashboard/intelligence", label: "Intelligence" },
  { href: RECRUITING_FITMAP_PATH, label: "Recruiting FitMap" },
  { href: "/dashboard/proof-sprint", label: "Proof Sprint" },
  { href: "/dashboard/settings", label: "Settings" },
] as const;

export function AthleteOverviewHome({ model }: AthleteOverviewHomeProps) {
  return (
    <div
      className="space-y-6 overflow-x-hidden"
      data-athlete-overview="true"
      aria-labelledby="athlete-overview-heading"
    >
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Home
        </p>
        <p
          id="athlete-overview-heading"
          className="font-display text-3xl text-white"
        >
          {model.athleteDisplayName}
        </p>
        <p className="text-sm text-muted">
          Recruiting stage:{" "}
          <span className="text-white">{model.recruitingStage}</span>
        </p>
      </header>

      {model.loadError ? (
        <AthleteSurfaceState
          kind="server-error"
          title="Some Home data could not load"
          body="This is not a missing profile. Retry this page, or open a module directly. Your saved work is unchanged."
        >
          <Link
            href={RECRUITING_FITMAP_PATH}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Open Recruiting FitMap
          </Link>
        </AthleteSurfaceState>
      ) : null}

      <GlassPanel className="space-y-4 border border-gold/30 bg-gold/5 p-4 sm:p-5">
        <div className="space-y-1">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            What matters now
          </p>
          <p className="text-lg font-medium text-white">{model.whatMattersNow}</p>
          <p className="text-sm leading-relaxed text-white/85">{model.whyItMatters}</p>
        </div>
        {model.primaryActions.length > 0 ? (
          <ul className="space-y-3">
            {model.primaryActions.slice(0, 3).map((action, index) => (
              <li key={action.id}>
                <div className="rounded-sm border border-white/10 bg-black/20 p-3">
                  <p className="text-sm font-medium text-white">
                    {index + 1}. {action.title}
                  </p>
                  <p className="mt-1 text-xs text-muted">{action.reason}</p>
                  {action.href ? (
                    <Link
                      href={action.href}
                      prefetch={false}
                      className="mt-2 inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                    >
                      Open →
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <AthleteSurfaceState
            kind="empty"
            title="No next action yet"
            body="Open Recruiting FitMap to build or continue your college list. Empty recruiting data stays here — it does not send you through Setup."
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
      </GlassPanel>

      <nav aria-label="Athlete modules" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {MODULE_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm border border-white/15 bg-white/[0.03] px-4 py-3 font-hud text-xs uppercase tracking-wider text-white/90 transition hover:border-gold/40 hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
