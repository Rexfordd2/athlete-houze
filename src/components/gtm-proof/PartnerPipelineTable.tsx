import type { SafePartnerPipelineRecord } from "@/lib/gtm-proof/types";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface PartnerPipelineTableProps {
  partners: SafePartnerPipelineRecord[];
}

function formatCents(cents: number | null): string {
  if (cents == null) return "—";
  return `$${(cents / 100).toFixed(0)}`;
}

export function PartnerPipelineTable({ partners }: PartnerPipelineTableProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Partner Pipeline
      </p>
      {partners.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No partner records yet</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase text-muted">
                <th className="pb-2 pr-4">Name</th>
                <th className="pb-2 pr-4">Type</th>
                <th className="pb-2 pr-4">Stage</th>
                <th className="pb-2 pr-4">Priority</th>
                <th className="pb-2 pr-4">Value</th>
                <th className="pb-2">Next Step</th>
              </tr>
            </thead>
            <tbody>
              {partners.map((p) => (
                <tr key={p.id} className="border-b border-white/5">
                  <td className="py-2 pr-4 text-white">{p.name}</td>
                  <td className="py-2 pr-4 text-muted">{p.partnerType}</td>
                  <td className="py-2 pr-4 text-electric">{p.stage.replace(/_/g, " ")}</td>
                  <td className="py-2 pr-4 text-muted">{p.priority}</td>
                  <td className="py-2 pr-4 text-white">
                    {formatCents(p.estimatedValueCents)}
                    {p.probability != null ? ` (${p.probability}%)` : ""}
                  </td>
                  <td className="py-2 text-muted">{p.nextStep ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </GlassPanel>
  );
}
