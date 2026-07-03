import type { SafePilotCommitment } from "@/lib/gtm-proof/types";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface PilotCommitmentsTableProps {
  commitments: SafePilotCommitment[];
}

function formatCents(cents: number | null): string {
  if (cents == null) return "—";
  return `$${(cents / 100).toFixed(0)}`;
}

export function PilotCommitmentsTable({
  commitments,
}: PilotCommitmentsTableProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Pilot Commitments
      </p>
      <p className="mt-1 text-xs text-muted">
        Manual proof tracking only — no payment or signature workflow
      </p>
      {commitments.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No commitments tracked yet</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase text-muted">
                <th className="pb-2 pr-4">Type</th>
                <th className="pb-2 pr-4">Status</th>
                <th className="pb-2 pr-4">Amount</th>
                <th className="pb-2 pr-4">Revenue</th>
                <th className="pb-2">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {commitments.map((c) => (
                <tr key={c.id} className="border-b border-white/5">
                  <td className="py-2 pr-4 text-white">
                    {c.commitmentType.replace(/_/g, " ")}
                  </td>
                  <td className="py-2 pr-4 text-electric">{c.status}</td>
                  <td className="py-2 pr-4 text-white">{formatCents(c.amountCents)}</td>
                  <td className="py-2 pr-4">
                    {c.isRevenueConfirmed ? (
                      <span className="text-emerald-400">Confirmed</span>
                    ) : (
                      <span className="text-muted">Unconfirmed</span>
                    )}
                  </td>
                  <td className="py-2 text-muted">
                    {c.evidenceType.replace(/_/g, " ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </GlassPanel>
  );
}
