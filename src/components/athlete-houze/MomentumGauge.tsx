import type { MomentumBreakdown } from "@/lib/athlete-houze/types";

interface MomentumGaugeProps {
  momentum: MomentumBreakdown;
}

export function MomentumGauge({ momentum }: MomentumGaugeProps) {
  const rows = [
    { label: "Training", value: momentum.training },
    { label: "Proof", value: momentum.proof },
    { label: "Visibility", value: momentum.visibility },
    { label: "Readiness", value: momentum.readiness },
  ];

  return (
    <div className="rounded-sm border border-gold/20 bg-graphite/70 p-5">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">Momentum</p>
      <p className="mt-2 font-display text-4xl text-white">{momentum.overall}</p>
      <p className="mt-2 text-xs text-muted">{momentum.label}</p>
      <div className="mt-4 space-y-2">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="flex justify-between text-xs text-muted">
              <span>{row.label}</span>
              <span>{row.value}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gold/80"
                style={{ width: `${row.value}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
