import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { AthleteProgressSummaryModel } from "@/lib/athlete-experience";
import { cn } from "@/lib/cn";

interface AthleteProgressSummaryProps {
  model: AthleteProgressSummaryModel;
}

function MetricBar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div className="space-y-1">
      <div className="flex justify-between gap-2 text-xs text-muted">
        <span>{label}</span>
        <span aria-hidden>{value}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-sm bg-white/10 motion-reduce:transition-none"
        role="img"
        aria-label={`${label}: ${value}${max > 0 ? ` of about ${max}` : ""}`}
      >
        <div
          className={cn(
            "h-full rounded-sm bg-gold/70 transition-[width] duration-500 motion-reduce:transition-none",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="sr-only">
        {label} equals {value}
        {max > 0 ? ` relative to peak ${max} in this window` : ""}.
      </p>
    </div>
  );
}

export function AthleteProgressSummary({ model }: AthleteProgressSummaryProps) {
  return (
    <div
      className="space-y-6 overflow-x-hidden"
      data-athlete-progress="true"
      aria-labelledby="progress-heading"
    >
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Progress
        </p>
        <h1 id="progress-heading" className="font-display text-3xl text-white">
          Your recruiting progress
        </h1>
        <p className="text-sm text-muted">{model.honestyNote}</p>
      </header>

      {model.empty ? (
        <GlassPanel className="p-4" data-empty-state="progress">
          <p className="text-sm text-muted">
            No progress events recorded yet. Complete Weekly Plan steps, verify school
            sources, invite support, or review Journey — those show up here.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/dashboard/recruiting-board/plan"
              className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 py-2 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Weekly Plan
            </Link>
            <Link
              href="/dashboard/recruiting-board"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 font-hud text-xs uppercase tracking-wider text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Recruiting Board
            </Link>
          </div>
        </GlassPanel>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {model.windows.map((window) => {
          const peak = Math.max(
            window.completedActions,
            window.evidenceAdded,
            window.schoolMovement,
            window.stakeholderInvolvement,
            window.journeyChanges,
            window.engagementEvidence,
            1,
          );
          return (
            <GlassPanel key={window.windowDays} className="space-y-4 p-4">
              <div>
                <h2 className="font-display text-lg text-white">{window.label}</h2>
                <p className="mt-1 text-sm text-white/85">{window.summaryText}</p>
              </div>
              <div className="space-y-3">
                <MetricBar label="Completed actions" value={window.completedActions} max={peak} />
                <MetricBar label="Evidence added" value={window.evidenceAdded} max={peak} />
                <MetricBar label="School movement" value={window.schoolMovement} max={peak} />
                <MetricBar
                  label="Stakeholder involvement"
                  value={window.stakeholderInvolvement}
                  max={peak}
                />
                <MetricBar
                  label="Meaningful Journey changes"
                  value={window.journeyChanges}
                  max={peak}
                />
                <MetricBar
                  label="Engagement evidence"
                  value={window.engagementEvidence}
                  max={peak}
                />
              </div>
            </GlassPanel>
          );
        })}
      </div>

      <GlassPanel className="space-y-2 p-4">
        <h2 className="font-display text-lg text-white">All-time recorded totals</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          {(
            [
              ["Completed actions", model.totals.completedActions],
              ["Evidence added", model.totals.evidenceAdded],
              ["School movement", model.totals.schoolMovement],
              ["Stakeholder involvement", model.totals.stakeholderInvolvement],
              ["Journey changes", model.totals.journeyChanges],
              ["Engagement evidence", model.totals.engagementEvidence],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-sm border border-white/10 bg-black/20 p-2.5">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 font-display text-xl text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </GlassPanel>
    </div>
  );
}
