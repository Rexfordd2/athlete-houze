import type { AthleteFacingWeeklyPackage } from "@/lib/recruiting-board/types";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ProofChecklist } from "@/components/recruiting-board/ProofChecklist";
import { buildPlainEnglishWeeklyPlan } from "@/lib/recruiting-board/weekly-plan-copy";

interface WeeklyPlanSummaryProps {
  pkg: AthleteFacingWeeklyPackage;
  draftCount?: number | null;
  setupHref?: string;
}

export function WeeklyPlanSummary({ pkg, draftCount, setupHref }: WeeklyPlanSummaryProps) {
  const planLines = buildPlainEnglishWeeklyPlan(pkg, draftCount);

  return (
    <div className="space-y-4">
      <GlassPanel>
        <h2 className="font-display text-xl text-white">Your plan this week</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-white/90">
          {planLines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </GlassPanel>

      <ProofChecklist items={pkg.missingProof} setupHref={setupHref} />

      {pkg.pathwaySummary && (
        <GlassPanel>
          <h3 className="font-hud text-xs uppercase tracking-wider text-gold">At a glance</h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted">Top schools</dt>
              <dd className="text-white">{pkg.pathwaySummary.best25Count}</dd>
            </div>
            <div>
              <dt className="text-muted">More schools</dt>
              <dd className="text-white">{pkg.pathwaySummary.additional75Count}</dd>
            </div>
            <div>
              <dt className="text-muted">Need extra checking</dt>
              <dd className="text-white">{pkg.pathwaySummary.fallbackCount}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-muted">{pkg.pathwaySummary.summary}</p>
        </GlassPanel>
      )}
    </div>
  );
}
