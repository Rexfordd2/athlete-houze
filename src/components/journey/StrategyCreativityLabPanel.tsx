import { GlassPanel } from "@/components/ui/GlassPanel";
import type { JourneyOverview } from "@/lib/athlete-journey";
import { LAB_VARIATION_CATALOG } from "@/lib/athlete-journey";

export function StrategyCreativityLabPanel({
  overview,
}: {
  overview: JourneyOverview;
}) {
  const experiment = overview.activeExperiment;

  return (
    <GlassPanel accentColor="#00b4ff">
      <p className="font-hud text-xs uppercase tracking-wider text-electric">
        Strategy and Creativity Lab
      </p>
      <p className="mt-2 text-sm text-muted">
        Expand one dominant strength through a single variation. Edge unlocks only when
        Floor is clear and Gaps are limited.
      </p>

      {!overview.edgeAllowed && !experiment ? (
        <p className="mt-4 rounded-sm border border-white/10 bg-white/[0.03] p-3 text-sm text-white/90">
          Lab start is paused while Floor or multiple Gaps are active. Resolve recovery,
          academics, barriers, or proof first.
        </p>
      ) : null}

      {experiment ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <LabField label="Dominant strength" value={experiment.dominantStrength.label} />
          <LabField
            label="Competitive context"
            value={`${experiment.competitiveContext.position} · ${experiment.competitiveContext.currentLevel}`}
          />
          <LabField label="Variation tested" value={experiment.variationTested.summary} />
          <LabField label="Athlete reasoning" value={experiment.athleteReasoning} />
          <LabField
            label="Result"
            value={`${experiment.result.outcome}: ${experiment.result.summary}`}
          />
          <LabField label="Evidence" value={experiment.evidence.summary} />
          <LabField
            label="Lesson"
            value={experiment.lesson || "Lesson appears when the experiment completes."}
          />
          <LabField
            label="Next experiment"
            value={
              experiment.nextExperiment?.summary ??
              "Plan the next one-change variation after review."
            }
          />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-muted">
            No active experiment. When Edge is allowed, Lab experiments persist as Athlete
            Graph evidence metadata (not a separate dashboard).
          </p>
          <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
            Variation catalog (examples)
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {LAB_VARIATION_CATALOG.slice(0, 4).map((v) => (
              <li
                key={v.catalogKey}
                className="rounded-sm border border-white/10 px-3 py-2 text-xs text-white/90"
              >
                {v.summary}
              </li>
            ))}
          </ul>
        </div>
      )}
    </GlassPanel>
  );
}

function LabField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border border-white/10 p-3">
      <p className="font-hud text-[10px] uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 text-sm text-white">{value}</p>
    </div>
  );
}
