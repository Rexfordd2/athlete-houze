import type {
  ConversionMilestone,
  GtmInvestorProofSummary,
  MissingProofItem,
} from "@/lib/gtm-proof/types";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface InvestorProofSummaryProps {
  summary: GtmInvestorProofSummary;
  milestones: ConversionMilestone[];
  missingItems: MissingProofItem[];
}

export function InvestorProofSummary({
  summary,
  milestones,
  missingItems,
}: InvestorProofSummaryProps) {
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Investor Proof Summary
        </p>

        {summary.proven.length > 0 ? (
          <div className="mt-4">
            <p className="text-xs uppercase text-emerald-400">Proven</p>
            <ul className="mt-2 space-y-1 text-sm text-white">
              {summary.proven.map((item) => (
                <li key={item}>✓ {item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {summary.notProvenYet.length > 0 ? (
          <div className="mt-4">
            <p className="text-xs uppercase text-amber-400">Not proven yet</p>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {summary.notProvenYet.map((item) => (
                <li key={item}>○ {item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {summary.missingEvidence.length > 0 ? (
          <div className="mt-4">
            <p className="text-xs uppercase text-red-400">Missing evidence</p>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              {summary.missingEvidence.map((item) => (
                <li key={item}>! {item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {summary.nextProofActions.length > 0 ? (
          <div className="mt-4">
            <p className="text-xs uppercase text-electric">Next proof actions</p>
            <ul className="mt-2 space-y-1 text-sm text-white">
              {summary.nextProofActions.map((item) => (
                <li key={item}>→ {item}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </GlassPanel>

      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Conversion Milestones
        </p>
        <ul className="mt-4 space-y-2">
          {milestones.map((m) => (
            <li
              key={m.key}
              className="flex items-center justify-between rounded border border-white/5 bg-white/5 p-3 text-sm"
            >
              <span className={m.achieved ? "text-emerald-400" : "text-muted"}>
                {m.achieved ? "✓" : "○"} {m.label}
              </span>
              <span className="font-hud text-xs text-white">{m.count}</span>
            </li>
          ))}
        </ul>

        {missingItems.length > 0 ? (
          <div className="mt-6">
            <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
              Missing Proof Checklist
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {missingItems.map((item) => (
                <li
                  key={item.key}
                  className={
                    item.severity === "warning" ? "text-amber-400" : "text-muted"
                  }
                >
                  {item.label}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </GlassPanel>
    </section>
  );
}
