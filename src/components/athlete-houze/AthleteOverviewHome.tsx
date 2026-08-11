import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { AthleteOverviewModel } from "@/lib/athlete-experience";
import {
  ATHLETE_PIPELINE_STAGE_LABELS,
  type AthletePipelineStage,
} from "@/lib/recruiting-board/pipeline-stages";
import { cn } from "@/lib/cn";

interface AthleteOverviewHomeProps {
  model: AthleteOverviewModel;
}

function ownerLabel(owner: string): string {
  switch (owner) {
    case "parent":
    case "guardian":
      return "Parent / guardian";
    case "coach":
      return "Coach";
    case "trainer":
      return "Trainer";
    case "support_team":
      return "Support team";
    default:
      return "Athlete";
  }
}

export function AthleteOverviewHome({ model }: AthleteOverviewHomeProps) {
  return (
    <div
      className="space-y-6 overflow-x-hidden"
      data-athlete-overview="true"
      aria-labelledby="athlete-overview-heading"
    >
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Overview
        </p>
        <h1
          id="athlete-overview-heading"
          className="font-display text-3xl text-white"
        >
          {model.athleteDisplayName}
        </h1>
        <p className="text-sm text-muted">
          Recruiting stage:{" "}
          <span className="text-white">{model.recruitingStage}</span>
        </p>
      </header>

      {model.loadError ? (
        <div
          className="rounded-sm border border-amber-500/30 bg-amber-500/5 p-4"
          role="alert"
        >
          <p className="text-sm text-amber-100">
            Some live data could not load ({model.loadError}). Your profile links
            below still work — retry when ready.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/dashboard/recruiting-board"
              prefetch={false}
              className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Open Recruiting Board
            </Link>
            <Link
              href="/dashboard/passport"
              prefetch={false}
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Open Passport
            </Link>
          </div>
        </div>
      ) : null}

      {/* Hierarchy 1–5 */}
      <GlassPanel className="space-y-4 border border-gold/30 bg-gold/5 p-4 sm:p-5">
        <div className="space-y-1">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            1 · What matters now
          </p>
          <p className="text-lg font-medium text-white">{model.whatMattersNow}</p>
        </div>
        <div className="space-y-1">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
            2 · Why it matters
          </p>
          <p className="text-sm leading-relaxed text-white/85">{model.whyItMatters}</p>
        </div>
        <div className="space-y-3">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
            3 · What to do
          </p>
          <ul className="space-y-3">
            {model.primaryActions.map((action, index) => (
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
          {model.primaryActions.length === 0 ? (
            <p className="text-sm text-muted">
              No primary actions yet.{" "}
              <Link
                href="/dashboard/recruiting-board"
                prefetch={false}
                className="text-gold underline"
              >
                Build a Recruiting Board
              </Link>{" "}
              to get started.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <div>
            <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
              4 · Who owns it
            </p>
            <p className="mt-1 text-white">{ownerLabel(model.whoOwnsIt)}</p>
          </div>
          <div>
            <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
              5 · When it is due
            </p>
            <p className="mt-1 text-white">
              {model.whenDue ?? "Set a due date on Weekly Plan"}
            </p>
          </div>
        </div>
      </GlassPanel>

      {/* Pipeline */}
      <GlassPanel className="space-y-3 p-4" aria-labelledby="pipeline-heading">
        <h2 id="pipeline-heading" className="font-display text-lg text-white">
          School pipeline
        </h2>
        {model.pipeline && model.pipeline.total > 0 ? (
          <>
            <ul
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              aria-label="School pipeline stages"
            >
              {model.pipeline.lanes.map((lane) => (
                <li
                  key={lane.stage}
                  className={cn(
                    "rounded-sm border border-white/10 bg-black/20 p-2.5",
                    lane.count > 0 && "border-gold/20",
                  )}
                >
                  <p className="text-[11px] leading-snug text-muted">
                    {ATHLETE_PIPELINE_STAGE_LABELS[lane.stage as AthletePipelineStage]}
                  </p>
                  <p
                    className="mt-1 font-display text-xl text-white"
                    aria-label={`${lane.label}: ${lane.count}`}
                  >
                    {lane.count}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">{model.pipeline.honestyNote}</p>
          </>
        ) : (
          <p className="text-sm text-muted" data-empty-state="pipeline">
            No schools on a board yet. Pipeline lanes fill after you save a Recruiting
            Board.
          </p>
        )}
      </GlassPanel>

      {/* Readiness */}
      <GlassPanel className="space-y-3 p-4">
        <h2 className="font-display text-lg text-white">Readiness</h2>
        <p className="text-sm text-white/85">
          Ready-to-act checks: {model.readiness.metCount} / {model.readiness.totalCount}
        </p>
        <p className="text-sm text-muted">{model.readiness.passportLabel}</p>
        <ul className="space-y-1.5">
          {model.readiness.checklist.map((item) => (
            <li key={item.id} className="flex items-start gap-2 text-sm text-white/85">
              <span
                className={cn(
                  "mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border text-[10px]",
                  item.met
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                    : "border-white/15 bg-white/5 text-muted",
                )}
                aria-hidden
              >
                {item.met ? "✓" : ""}
              </span>
              <span>
                {item.label}
                <span className="sr-only">{item.met ? " — met" : " — not yet met"}</span>
              </span>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel className="space-y-3 p-4">
          <h2 className="font-display text-lg text-white">Journey changes</h2>
          {model.journeyChanges.length > 0 ? (
            <ul className="space-y-2">
              {model.journeyChanges.map((c) => (
                <li key={c.id} className="text-sm text-white/85">
                  <span className="text-muted">{c.domainLabel ?? "Journey"} · </span>
                  {c.summary}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted" data-empty-state="journey">
              No Journey decisions yet.{" "}
              <Link
                href="/dashboard/journey"
                prefetch={false}
                className="text-gold underline"
              >
                Open Athlete Journey
              </Link>
            </p>
          )}
        </GlassPanel>

        <GlassPanel className="space-y-3 p-4">
          <h2 className="font-display text-lg text-white">Support-team requests</h2>
          {model.supportRequests.length > 0 ? (
            <ul className="space-y-2">
              {model.supportRequests.map((r) => (
                <li key={r.id} className="text-sm text-white/85">
                  {r.kind.replace(/_/g, " ")}
                  {r.dueAt ? (
                    <span className="text-muted"> · due {r.dueAt.slice(0, 10)}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted" data-empty-state="support">
              No open support requests.{" "}
              <Link
                href="/dashboard/support-team"
                prefetch={false}
                className="text-gold underline"
              >
                Invite a parent or coach
              </Link>
            </p>
          )}
        </GlassPanel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel className="space-y-3 p-4">
          <h2 className="font-display text-lg text-white">Deadlines</h2>
          {model.deadlines.length > 0 ? (
            <ul className="space-y-2">
              {model.deadlines.map((d) => (
                <li key={d.id} className="text-sm text-white/85">
                  <span className="text-white">{d.label}</span>
                  <span className="text-muted">
                    {" "}
                    · {ownerLabel(d.owner)}
                    {d.dueAt ? ` · ${d.dueAt.slice(0, 10)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted" data-empty-state="deadlines">
              No deadlines yet. Weekly Plan and Journey review dates appear here.
            </p>
          )}
        </GlassPanel>

        <GlassPanel className="space-y-3 p-4">
          <h2 className="font-display text-lg text-white">Recent wins</h2>
          {model.recentWins.length > 0 ? (
            <ul className="space-y-2">
              {model.recentWins.map((w) => (
                <li key={w.id} className="text-sm text-white/85">
                  {w.label}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted" data-empty-state="wins">
              Wins appear when you complete tracker days, verify sources, or move schools.
            </p>
          )}
        </GlassPanel>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/dashboard/recruiting-board"
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Recruiting Board
        </Link>
        <Link
          href="/dashboard/recruiting-board/plan"
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Weekly Plan
        </Link>
        <Link
          href="/dashboard/progress"
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Progress
        </Link>
        <Link
          href="/dashboard/passport"
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Passport
        </Link>
      </div>
    </div>
  );
}
