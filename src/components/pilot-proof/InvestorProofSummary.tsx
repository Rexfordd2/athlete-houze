import { GlassPanel } from "@/components/ui/GlassPanel";
import type {
  InvestorProofSummary,
  MissingProofItem,
  SafePilotProofMetrics,
} from "@/lib/pilot-proof/types";

interface InvestorProofSummaryProps {
  summary: InvestorProofSummary;
  metrics: SafePilotProofMetrics | null;
  missingItems: MissingProofItem[];
}

export function InvestorProofSummaryPanel({
  summary,
  metrics,
  missingItems,
}: InvestorProofSummaryProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Investor Proof Summary
      </p>
      <h3 className="mt-2 font-display text-xl text-white">{summary.headline}</h3>
      <p className="mt-1 text-sm text-electric">Stage: {summary.wedgeStage}</p>
      <ul className="mt-4 space-y-1 text-sm text-muted">
        {summary.proofHighlights.map((h) => (
          <li key={h}>• {h}</li>
        ))}
      </ul>
      <div className="mt-4 grid gap-2 text-sm">
        <p className="text-muted">{summary.revenueNote}</p>
        <p className="text-muted">{summary.pipelineNote}</p>
      </div>
      {metrics ? (
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <MetricChip label="Paid" value={metrics.paidAthletesCount} />
          <MetricChip label="Registered" value={metrics.registeredAthletesCount} />
          <MetricChip label="Passports" value={metrics.publishedPassportsCount} />
          <MetricChip label="Share Links" value={metrics.shareLinksCreatedCount} />
        </div>
      ) : null}
      {missingItems.length > 0 ? (
        <div className="mt-4">
          <p className="font-hud text-xs uppercase text-muted">Missing Proof Items</p>
          <ul className="mt-2 space-y-1 text-sm">
            {missingItems.map((item) => (
              <li
                key={item.key}
                className={
                  item.severity === "warning" ? "text-amber-400/90" : "text-muted"
                }
              >
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </GlassPanel>
  );
}

function MetricChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-sm bg-white/5 px-3 py-2">
      <p className="font-hud text-xs uppercase text-muted">{label}</p>
      <p className="font-display text-lg text-white">{value}</p>
    </div>
  );
}
